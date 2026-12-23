=head1 NAME

FixMyStreet::Roles::Cobrand::Biffa - shared code for Arun and Melton WasteWorks

=head1 DESCRIPTION

# XXX

=cut

package FixMyStreet::Roles::Cobrand::Biffa;

use Moo::Role;
with 'FixMyStreet::Roles::Cobrand::Waste';

use DateTime;
use DateTime::Format::W3CDTF;
use FixMyStreet;
use Integrations::Whitespace;

has 'whitespace' => (
    is => 'lazy',
    default => sub {
        Integrations::Whitespace->new( %{ shift->feature('whitespace') } );
    },
);

use constant GARDEN_WASTE_SERVICE_ITEM_NAME => 'GW';
use constant WHITESPACE_UNDEF_DATE => '0001-01-01T00:00:00';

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

sub bin_services_for_address {
    my ( $self, $property ) = @_;

    my $uprn = $property->{uprn};
    my $site_services = $self->whitespace->GetSiteCollections($uprn);

    my $now_dt = DateTime->now->set_time_zone( FixMyStreet->local_time_zone );

    my @site_services_filtered;
    for my $service (@$site_services) {

use DDP class => { expand => 0 };
p $service;

        next
            unless $service->{ServiceItemName} eq
            GARDEN_WASTE_SERVICE_ITEM_NAME;

        # XXX These date checks are the same as for Bexley; we could
        # pull them into a shared method

        next if !$service->{NextCollectionDate};

        my $next_dt = eval {
            DateTime::Format::W3CDTF->parse_datetime(
                $service->{NextCollectionDate} );
        };
        if ($@) {
            warn $@;
            next;
        }

        my $from_dt = eval {
            DateTime::Format::W3CDTF->parse_datetime(
                $service->{SiteServiceValidFrom} );
        };
        if ($@) {
            warn $@;
            next;
        }
        next if $now_dt < $from_dt;

        if ( $service->{SiteServiceValidTo} ne WHITESPACE_UNDEF_DATE ) {
            my $to_dt = eval {
                DateTime::Format::W3CDTF->parse_datetime(
                    $service->{SiteServiceValidTo} );
            };
            if ($@) {
                warn $@;
                next;
            }
            next if $now_dt > $to_dt;
        }

        my $filtered_service = {
            id => $service->{SiteServiceID},
            service_id => $service->{ServiceItemName},
            service_name => '<Bin description>', # XXX
            service_description => 'Garden waste',
            round_schedule => $service->{RoundSchedule},
            next => $service->{NextCollectionDate},
            uprn => $uprn,
            garden_waste => 1,
        };

        push @site_services_filtered, $filtered_service;
    }

    return \@site_services_filtered;
}

# Will only ever be one service (garden), or nothing
sub garden_current_subscription {
    return $_[0]->{c}->stash->{service_data}->[0];
}

sub garden_service_name { 'garden waste collection service' }

# Biffa have not specified a maximum, so we use an arbitrary number
sub waste_garden_maximum { 100 }

1;
