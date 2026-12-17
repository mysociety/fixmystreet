use Test::More;
use Test::Exception;
use Test::MockModule;
use Path::Tiny;
use Storable qw(retrieve);
use Time::HiRes qw(sleep);
use FixMyStreet;

# A backend with one call for each thing that might happen
{
    package Integrations::Dummy;
    use Moo;
    with 'Integrations::Roles::ParallelAPI';
    has backend_type => ( is => 'ro', default => 'dummy' );
    sub Good { "good $_[1]" }
    sub Bad { die "500 read timeout\n" }
    sub Slow { sleep 20 }
    sub Killed { kill KILL => $$; sleep 10 }
}

# The parts of $c that call_api uses
{
    package Dummy::Catalyst;
    use Moo;
    has stash => ( is => 'ro', default => sub { {} } );
    has cache => ( is => 'ro', default => sub { {} } );
    has headers => ( is => 'ro', default => sub { {} } );
    has detached => ( is => 'rw' );
    sub waste_cache_get { $_[0]->cache->{$_[1]} }
    sub waste_cache_set { $_[0]->cache->{$_[1]} = $_[2] }
    sub response { $_[0] }
    sub header { $_[0]->headers->{$_[1]} = $_[2] }
    # The real detach also stops execution by throwing an exception
    sub detach { my $self = shift; $self->detached([ @_ ]); die "detached\n" }
}

my $results_dir = Path::Tiny->tempdir;
my $script_dir = Path::Tiny->tempdir;
my $real_script = FixMyStreet->path_to('bin/fixmystreet.com/call-wasteworks-backend');

subtest 'call_api, foreground, script outputs nothing' => sub {
    my $c = run_call_api( script => 'exit 1' );
    is_error_page($c, 'No readable results from backend script');
};

subtest 'call_api, foreground, script stores a failure' => sub {
    my $c = run_call_api( script => store_results('{ _error => "500 read timeout" }') );
    is_error_page($c, '500 read timeout');
};

subtest 'call_api, background, script stores a failure' => sub {
    my %args = ( background => 1, script => store_results('{ _error => "500 read timeout" }') );

    my $c = run_call_api(%args);
    is $c->stash->{template}, 'waste/async_loading.html', 'first request shows loading page';

    wait_for_results();

    $c = run_call_api(%args);
    is_error_page($c, '500 read timeout');
};

subtest 'call-wasteworks-backend stores a failure if something goes wrong' => sub {
    my $file = $results_dir->child('results');
    my $output = qx($real_script --cobrand bromley --backend unknown --out $file --calls '[]' 2>&1);
    like $output, qr/^unknown bromley failed: \S/, 'failure output';
    ok retrieve($file)->{_error}, 'failure stored';
    $file->remove;
};

subtest '_parallel_api_calls' => sub {
    my $run = sub {
        my $args = ref $_[0] ? shift : {};
        my @calls = @_;
        # It only forks if not in test mode
        return with_test_mode(0, sub { Integrations::Dummy->new($args)->_parallel_api_calls(@calls) });
    };

    is_deeply $run->(Good => [ 1 ], Good => [ 2 ]),
        { 'Good 1' => 'good 1', 'Good 2' => 'good 2' },
        'all succeed';
    is_deeply $run->(Good => [ 1 ], Bad => [ 1 ]),
        { _error => 'Bad: 500 read timeout' },
        'one failure fails the whole batch';
    is_deeply $run->(Good => [ 1 ], Killed => [ 1 ]),
        { _error => 'Killed returned nothing (exit code 0, signal 9)' },
        'child dying without returning anything is a failure';

    my $start = time;
    is_deeply $run->(Slow => [ 1 ], Bad => [ 1 ], Slow => [ 2 ]),
        { _error => 'Bad: 500 read timeout' },
        'only the first failure is returned';
    cmp_ok time - $start, '<', 10, 'other calls are stopped';

    # Only 10 calls are run at once
    $start = time;
    is_deeply $run->(Bad => [ 1 ], map { (Slow => [ $_ ]) } 1..12),
        { _error => 'Bad: 500 read timeout' },
        'failure with calls waiting to start';
    cmp_ok time - $start, '<', 10, 'waiting calls are not made';

    $start = time;
    is_deeply $run->({ max_batch_time => 1 }, Slow => [ 1 ], Good => [ 1 ], Slow => [ 2 ]),
        { _error => 'Timed out after 1s waiting for Slow, Slow' },
        'batch taking too long is a failure';
    cmp_ok time - $start, '<', 10, 'calls are stopped';
};

done_testing;

# Runs call_api with the given Perl code in place of the real script.
# Returns the $c used, having checked that it detached.
sub run_call_api {
    my %args = @_;

    # Write the given code out as an executable, to be run instead of the real script
    my $script = $script_dir->child('script');
    $script->spew("#!$^X\n$args{script}\n");
    $script->chmod(0755);
    my $fms = Test::MockModule->new('FixMyStreet');
    $fms->mock(path_to => sub { "$script" });

    my $c = Dummy::Catalyst->new;
    FixMyStreet::override_config {
        WASTEWORKS_BACKEND_TMP_DIR => "$results_dir",
    }, sub {
        throws_ok {
            # The script is not used in test mode
            with_test_mode(0, sub {
                Integrations::Dummy->new->call_api($c, 'bromley', 'key', $args{background}, Good => [ 1 ]);
            });
        } qr/^detached$/, 'call_api detached';
    };
    return $c;
}

# Code for a script that stores the given results in the file passed as --out
sub store_results {
    my $results = shift;
    return "use Storable; my %args = \@ARGV; Storable::store($results, \$args{'--out'});";
}

sub wait_for_results {
    for (1..10) {
        return if grep { -s $_ } $results_dir->children;
        sleep 0.1;
    }
    fail 'script did not store any results';
}

sub is_error_page {
    my ($c, $error) = @_;
    is_deeply [ $c->detached->[0], $c->detached->[1][1] ], [ '/page_error', 503 ], 'shows error page';
    is $c->headers->{'X-Custom-Error-Provided'}, 'yes', 'stops web server replacing the page';
    is $c->stash->{internal_message}, "[bromley] call_api bromley:dummy:key failed: $error", 'actual error is logged';
    is_deeply $c->cache, {}, 'failure is not cached';
    is $results_dir->children, 0, 'results file is removed';
}

sub with_test_mode {
    my ($mode, $code) = @_;
    my $original = FixMyStreet->test_mode;
    FixMyStreet->test_mode($mode);
    my $result = eval { $code->() };
    my $error = $@;
    FixMyStreet->test_mode($original);
    die $error if $error;
    return $result;
}
