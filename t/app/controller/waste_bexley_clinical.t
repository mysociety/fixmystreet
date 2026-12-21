use FixMyStreet::Script::Reports;
use FixMyStreet::TestMech;
use t::Mock::Bexley;

my $mech = FixMyStreet::TestMech->new;

my $whitespace_mock = $bexley_mocks{whitespace};

my $body = $mech->create_body_ok( 2494, 'Bexley', { cobrand => 'bexley' } );

my $user
    = $mech->create_user_ok( 'bob@example.org', name => 'Original Name' );
my $staff_user = $mech->create_user_ok(
    'staff@example.org',
    name      => 'Staff User',
    from_body => $body,
);

FixMyStreet::override_config {
    MAPIT_URL => 'http://mapit.uk/',
    ALLOWED_COBRANDS => 'bexley',
    COBRAND_FEATURES => {
        waste => { bexley => 1 },
        whitespace => { bexley => { url => 'http://example.org/' } },
    },
}, sub {
    subtest 'Property with clinical waste' => sub {
        $mech->get_ok('/waste/10004');

        $mech->text_lacks(
            'This property is set up for clinical waste',
            'Staff message not visible',
        );

        $mech->content_unlike( qr/Clinical Waste Sack/,
            'No clinical waste shown in list of services' );
    };

    subtest 'Property without clinical waste' => sub {
        $mech->get_ok('/waste/10003');

        $mech->text_lacks(
            'This property is not set up for clinical waste',
            'Staff message not visible',
        );
    };

    subtest 'Logged in as staff' => sub {
        $mech->log_in_ok( $staff_user->email );

        $mech->get_ok('/waste/10004');

        $mech->text_contains(
            'This property is set up for clinical waste',
            'Staff message visible',
        );

        $mech->get_ok('/waste/10003');
        $mech->text_contains(
            'This property is not set up for clinical waste',
            'Staff message visible',
        );
    };
};

done_testing;
