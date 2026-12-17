use JSON::MaybeXS;
use Test::More;
use Test::Exception;
use Test::MockModule;
use SOAP::Lite;
use FixMyStreet;
use Integrations::Bartec;
use Integrations::Echo;
use Integrations::Whitespace;

my $response; # What SOAP::Lite should do when called
my $soap = Test::MockModule->new('SOAP::Lite');
$soap->mock(call => sub { $response->() });

my $success = sub { som('<TestResponse><TestResult><Answer>Yes</Answer></TestResult></TestResponse>') };
my $fault = sub { som('<soap:Fault><faultcode>soap:Server</faultcode><faultstring>Not found</faultstring></soap:Fault>') };
my $timeout = sub { die "500 read timeout at /some/file.pm line 12.\n" };
my $error = sub { die '500 ' . ('x' x 1000) . " at /some/file.pm line 12.\n" };

my %args = ( url => 'https://backend.example.org/api', auth_url => 'https://auth.example.org/', username => 'un', password => 'pw' );

foreach (
    # Backend, method, arguments, what is logged about the call, whether a fault dies
    [ 'Echo', 'call', [ 'Test' ], { call => 'Test' }, 0 ],
    [ 'Bartec', 'call', [ 'Test' ], { call => 'Test' }, 0 ],
    [ 'Bartec', 'Authenticate', [], { call => 'Authenticate' }, 0 ],
    [ 'Whitespace', 'call', [ 'Test', '123' ], { call => 'Test', info => '123' }, 1 ],
) {
    my ($backend, $method, $params, $details, $fault_dies) = @$_;

    my $class = "Integrations::$backend";
    my @log;
    my $mock = Test::MockModule->new($class);
    $mock->mock(log => sub { push @log, { line => $_[1], ident => $_[2] } });

    my $run = sub { $class->new(%args)->$method(@$params) };

    my $is_logged = sub {
        my %expected = @_;
        is @log, 1, 'one line logged';
        my $log = shift @log;
        is $log->{ident}, 'test_calls', 'call ident used';
        my $line = decode_json($log->{line});
        like delete $line->{seconds}, qr/^\d+(\.\d+)?$/, 'has time taken';
        like delete $line->{time}, qr/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/, 'has time';
        is_deeply $line, { %$details, host => 'backend.example.org', %expected }, 'rest is correct';
    };

    subtest "$backend $method" => sub {
        FixMyStreet::override_config {
            COBRAND_FEATURES => { lc $backend => { _fallback => { log_ident => 'test', call_log_ident => 'test_calls' } } },
        }, sub {
            $response = $success;
            lives_ok { $run->() } 'successful call';
            $is_logged->(outcome => 'ok');

            $response = $fault;
            if ($fault_dies) {
                throws_ok { $run->() } qr/^Not found/, 'fault dies';
            } else {
                lives_ok { $run->() } 'fault does not die';
            }
            $is_logged->(outcome => 'fault', error => 'Not found');

            $response = $timeout;
            throws_ok { $run->() } qr/^500 read timeout/, 'timeout dies';
            $is_logged->(outcome => 'timeout', error => '500 read timeout');

            $response = $error;
            throws_ok { $run->() } qr/^500 x{1000}/, 'other error dies';
            $is_logged->(outcome => 'error', error => '500 ' . ('x' x 196)); # truncated to 200
        };

        FixMyStreet::override_config {
            COBRAND_FEATURES => { lc $backend => { _fallback => { log_ident => 'test' } } },
        }, sub {
            $response = $success;
            lives_ok { $run->() } 'call with no call ident set';
            is @log, 0, 'nothing logged';
        };
    };
}

sub som {
    my $body = shift;
    return SOAP::Deserializer->deserialize(
        '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' . $body . '</soap:Body></soap:Envelope>');
}

done_testing;
