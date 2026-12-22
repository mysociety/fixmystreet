=head1 NAME

FixMyStreet::Roles::Cobrand::Biffa - shared code for Arun and Melton WasteWorks

=head1 DESCRIPTION

# XXX

=cut

package FixMyStreet::Roles::Cobrand::Biffa;

use Moo::Role;
with 'FixMyStreet::Roles::Cobrand::Waste';

use Integrations::Whitespace;

has 'whitespace' => (
    is => 'lazy',
    default => sub {
        Integrations::Whitespace->new( %{ shift->feature('whitespace') } );
    },
);

sub bin_addresses_for_postcode {
    my ( $self, $postcode ) = @_;

    my $addresses = $self->whitespace->GetActiveAddresses($postcode);

    # XXX Correct address format
    my @data = map {
        {   value => $_->{AccountSiteUprn},
            label => FixMyStreet::Template::title( $_->{SiteShortAddress} ),
        }
    } @$addresses;

    return \@data;
}

sub look_up_property {
    my ( $self, $uprn ) = @_;

    # XXX Implement fetch_whitespace_data like we do for Bexley

    my $site = $self->whitespace->GetSiteInfo($uprn);

    return {
        id => $uprn,
        uprn => $uprn,
        address => $site->{Site}{SiteFullAddress},
    };
}

1;
