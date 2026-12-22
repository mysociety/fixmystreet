=head1 NAME

FixMyStreet::Cobrand::Arun - code specific to the Arun cobrand

=head1 SYNOPSIS

# XXX

=head1 DESCRIPTION

=cut

package FixMyStreet::Cobrand::Arun;
use parent 'FixMyStreet::Cobrand::UKCouncils';

use strict;
use warnings;

use Moo;

with 'FixMyStreet::Cobrand::Arun::Waste';

sub council_area_id { return 2463; }
sub council_area { return 'Arun'; }
sub council_name { return 'Arun District Council'; }
sub council_url { return 'arun'; }

sub wasteworks_only { 1 }

sub asset_moniker { 'biffa' }

sub path_to_web_templates {
    my $self = shift;
    return [
        FixMyStreet->path_to( 'templates/web', $self->moniker ),
        FixMyStreet->path_to( 'templates/web/biffa' ),
        FixMyStreet->path_to( 'templates/web/fixmystreet-uk-councils' ),
    ];
}

sub path_to_email_templates {
    my ( $self, $lang_code ) = @_;
    return [
        FixMyStreet->path_to( 'templates', 'email', $self->moniker ),
        FixMyStreet->path_to( 'templates', 'email', 'biffa' ),
        FixMyStreet->path_to( 'templates', 'email', 'fixmystreet-uk-councils' ),
        FixMyStreet->path_to( 'templates', 'email', 'fixmystreet.com' ),
    ];
}

1;
