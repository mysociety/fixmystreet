=head1 NAME

Integrations::Roles::LogCalls - log how long backend SOAP calls take

=head1 SYNOPSIS

    my $som = $self->log_call({ call => 'GetEvent' }, sub { $self->endpoint->call(...) });

=head1 DESCRIPTION

Logs one line of JSON per call, whether it worked or not, e.g.

    {"call":"GetEvent","host":"echo.example.org","outcome":"ok","seconds":0.52,"time":"2026-12-14T21:05:00Z"}
    {"call":"GetEvent","error":"500 read timeout","host":"echo.example.org","outcome":"timeout","seconds":10.01,"time":"2026-12-14T21:05:00Z"}

C<outcome> is one of ok, fault (the backend returned a SOAP fault), timeout, or
error (any other failure). C<time> is when the call finished, in UTC.

=cut

package Integrations::Roles::LogCalls;

use Moo::Role;
use DateTime;
use FixMyStreet;
use JSON::MaybeXS ();
use Time::HiRes;
use Try::Tiny;

# Syslog can truncate long lines, which would leave us with invalid JSON
use constant MAX_ERROR_LENGTH => 200;

=head2 call_log_ident

The syslog ident to use, from the backend's fallback config. This is separate
from C<log_ident>, which is used for everything else. Calls are not logged if
it is not set.

=cut

has call_log_ident => (
    is => 'lazy',
    default => sub {
        my $self = shift;
        my $features = FixMyStreet->config('COBRAND_FEATURES');
        return unless $features && ref $features eq 'HASH';
        my $feature = $features->{$self->backend_type};
        return unless $feature && ref $feature eq 'HASH';
        my $f = $feature->{_fallback};
        return $f->{call_log_ident};
    }
);

=head2 log_call

Given a hashref of what to log about a call, and a sub that makes it, returns
the result of the sub. If it dies, that is logged and then passed on.

=cut

sub log_call {
    my ($self, $details, $sub) = @_;

    my $start = Time::HiRes::time();

    my $som = try {
        $sub->();
    } catch {
        (my $error = $_) =~ s/ at \S+ line \d+\.?\s*$//;
        my $outcome = $error =~ /timeout|timed out/i ? 'timeout' : 'error';
        $self->_write_call_log($details, $start, $outcome, $error);
        die $_;
    };

    if ($som->fault) {
        $self->_write_call_log($details, $start, 'fault', $som->faultstring);
    } else {
        $self->_write_call_log($details, $start, 'ok');
    }
    return $som;
}

sub _write_call_log {
    my ($self, $details, $start, $outcome, $error) = @_;

    my $ident = $self->call_log_ident or return;
    my ($host) = ($self->url || '') =~ m{^https?://([^/:]+)};
    my $line = {
        %$details,
        host => $host,
        outcome => $outcome,
        seconds => 0 + sprintf('%.2f', Time::HiRes::time() - $start),
        time => DateTime->now->iso8601 . 'Z',
        defined $error ? (error => substr($error, 0, MAX_ERROR_LENGTH)) : (),
    };
    $self->log(JSON::MaybeXS->new(utf8 => 1, canonical => 1)->encode($line), $ident);
}

1;
