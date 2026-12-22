package FixMyStreet::Cobrand::Arun::Waste;

use Moo::Role;
with 'FixMyStreet::Roles::Cobrand::Waste';

use Integrations::Whitespace;

has 'whitespace' => (
    is => 'lazy',
    default => sub {
        Integrations::Whitespace->new( %{ shift->feature('whitespace') } );
    },
);

# XXX Move things to a shared Biffa role for Arun and Merton as appropriate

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

1;
