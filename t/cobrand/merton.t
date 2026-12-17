use CGI::Simple;
use Test::MockModule;
use FixMyStreet::TestMech;
use HTML::Selector::Element qw(find);
use FixMyStreet::Script::Reports;
use FixMyStreet::Script::Alerts;
use FixMyStreet::Script::CSVExport;
use Open311::PostServiceRequestUpdates;
use File::Temp 'tempdir';

FixMyStreet::App->log->disable('info');
END { FixMyStreet::App->log->enable('info'); }

my $mech = FixMyStreet::TestMech->new;
my $cobrand = Test::MockModule->new('FixMyStreet::Cobrand::Merton');

$cobrand->mock('area_types', sub { [ 'LBO' ] });

my $superuser = $mech->create_user_ok('superuser@example.com', name => 'Super User', is_superuser => 1);
my $merton = $mech->create_body_ok(2500, 'Merton Council', {
    api_key => 'aaa',
    jurisdiction => 'merton',
    endpoint => 'http://endpoint.example.org',
    send_method => 'Open311',
    send_comments => 1,
    comment_user => $superuser,
    cobrand => 'merton'
});
my @cats = ('Litter', 'Other', 'Potholes', 'Traffic lights');
for my $contact ( @cats ) {
    $mech->create_contact_ok(body_id => $merton->id, category => $contact, email => "\L$contact\@merton.example.org",
        extra => { anonymous_allowed => 1 });
}
$mech->create_contact_ok(body_id => $merton->id, category => 'Trees', email => 'Ezytreev-Trees');

my $hackney = $mech->create_body_ok(2508, 'Hackney Council', { cobrand => 'hackney' });
for my $contact ( @cats ) {
    $mech->create_contact_ok(body_id => $hackney->id, category => $contact, email => "\L$contact\@hackney.example.org");
}

my $counciluser = $mech->create_user_ok('counciluser@example.com', name => 'Council User', from_body => $merton);
my $normaluser = $mech->create_user_ok('normaluser@example.com', name => 'Normal User');
my $hackneyuser = $mech->create_user_ok('hackneyuser@example.com', name => 'Hackney User', from_body => $hackney);

$normaluser->update({ phone => "+447123456789" });

my ($problem1) = $mech->create_problems_for_body(1, $merton->id, 'Title', {
    postcode => 'SM4 5DX', areas => ",2500,", category => 'Potholes',
    cobrand => 'merton', user => $normaluser, state => 'fixed'
});

my ($problem2) = $mech->create_problems_for_body(1, $hackney->id, 'Title', {
    postcode => 'E8 1DY', areas => ",2508,", category => 'Litter',
    cobrand => 'fixmystreet', user => $normaluser, state => 'fixed'
});


FixMyStreet::override_config {
    ALLOWED_COBRANDS => [ 'merton', 'tfl' ],
    MAPIT_URL => 'http://mapit.uk/',
    COBRAND_FEATURES => {
        anonymous_account => {
            merton => 'anonymous'
        },
    },
}, sub {
    ok $mech->host('merton.fixmystreet.com'), 'set host';

    subtest 'cobrand homepage displays council name' => sub {
        $mech->get_ok('/');
        $mech->content_contains('Merton Council');
    };

    subtest 'reports page displays council name' => sub {
        $mech->get_ok('/reports/Merton');
        $mech->content_contains('Merton Council');
    };

    subtest 'External ID is shown on report page' => sub {
        my ($report) = $mech->create_problems_for_body(1, $merton->id, 'Test Report', {
            category => 'Litter', cobrand => 'merton',
            external_id => 'merton-123', whensent => \'current_timestamp',
        });
        $mech->get_ok('/report/' . $report->id);
        $mech->content_contains("Council ref:&nbsp;" . $report->external_id);
    };

    subtest "test report creation anonymously by button" => sub {
        $mech->get_ok('/around');
        $mech->submit_form_ok( { with_fields => { pc => 'SM4 5DX', } }, "submit location" );
        $mech->follow_link_ok( { text_regex => qr/skip this step/i, }, "follow 'skip this step' link" );
        $mech->submit_form_ok( { with_fields => { category => 'Litter', } }, "submit category" );
        $mech->submit_form_ok(
            {
                button => 'report_anonymously',
                with_fields => {
                    title => 'Anonymous Test Report 1',
                    detail => 'Test report details.',
                    category => 'Litter',
                }
            },
            "submit report anonymously"
        );
        my $report = FixMyStreet::DB->resultset("Problem")->find({ title => 'Anonymous Test Report 1'});
        ok $report, "Found the report";

        $mech->content_contains('Your issue has been sent.');
        $mech->content_contains('FixMyStreet report number:<br><strong>' . $report->id);

        is_deeply $mech->page_errors, [], "check there were no errors";

        is $report->state, 'confirmed', "report confirmed";
        $mech->get_ok( '/report/' . $report->id );

        is $report->bodies_str, $merton->id;
        is $report->name, 'Anonymous user';
        is $report->user->email, 'anonymous@anonymous-fms.merton.gov.uk';
        is $report->anonymous, 1; # Doesn't change behaviour here, but uses anon account's name always
        is $report->get_extra_metadata('contributed_as'), 'anonymous_user';

        my $alert = FixMyStreet::App->model('DB::Alert')->find( {
            user => $report->user,
            alert_type => 'new_updates',
            parameter => $report->id,
        } );
        is $alert, undef, "no alert created";

        $mech->not_logged_in_ok;
    };

    subtest "hides the TfL River Piers category" => sub {
        my $tfl = $mech->create_body_ok(2500, 'TfL');
        $mech->create_contact_ok(body_id => $tfl->id, category => 'River Piers', email => 'tfl@example.org');
        $mech->create_contact_ok(body_id => $tfl->id, category => 'River Piers - Cleaning', email => 'tfl@example.org');
        $mech->create_contact_ok(body_id => $tfl->id, category => 'River Piers Damage doors and glass', email => 'tfl@example.org');

        my $json = $mech->get_ok_json('/report/new/ajax?latitude=51.400975&longitude=-0.19655');
        my $categories = [sort keys %{$json->{by_category}}];
        is_deeply $categories, ['Litter', 'Other', 'Potholes', 'Traffic lights', 'Trees'], "Merton doesn't have any River Piers categories";
    };
};

subtest 'only Merton staff can reopen closed reports on Merton cobrand' => sub {
    FixMyStreet::override_config {
        ALLOWED_COBRANDS => [ 'merton' ],
        MAPIT_URL => 'http://mapit.uk/',
    }, sub {
        test_reopen_problem($normaluser, $problem1);
        test_reopen_problem($counciluser, $problem1);
    };
};

subtest 'only Merton staff can reopen closed reports in Merton on fixmystreet.com' => sub {
    FixMyStreet::override_config {
        ALLOWED_COBRANDS => [ 'fixmystreet', 'merton' ],
        MAPIT_URL => 'http://mapit.uk/',
    }, sub {
        test_reopen_problem($normaluser, $problem1);
        test_reopen_problem($counciluser, $problem1);
    };
};

subtest 'staff and problems for other bodies are not affected by this change on fixmystreet.com' => sub {
    FixMyStreet::override_config {
        ALLOWED_COBRANDS => [ 'fixmystreet' ],
        MAPIT_URL => 'http://mapit.uk/',
    }, sub {
        test_visit_problem($normaluser, $problem2);
        test_visit_problem($hackneyuser, $problem2);
    };
};

my $kingston = $mech->create_body_ok(2480, 'Kingston upon Thames Council', {
    cobrand => 'kingston'
});

my @kingston_cats = ('Graffiti', 'Fly-tipping');
for my $contact ( @kingston_cats ) {
    $mech->create_contact_ok(body_id => $kingston->id, category => $contact, email => "\L$contact\@kingston.example.org",);
}

FixMyStreet::DB->resultset('BodyArea')->find_or_create({ area_id => 2480, body_id => $merton->id });

subtest 'Merton responsible for park in Kingston' => sub {
    FixMyStreet::override_config {
        ALLOWED_COBRANDS => [ 'merton', 'kingston', 'fixmystreet' ],
        MAPIT_URL => 'http://mapit.uk/',
    }, sub {
        foreach my $host (qw/merton www/) {
            subtest "reports on $host cobrand in Commons Extension only has Merton categories" => sub {
                $mech->host("$host.fixmystreet.com");

                $cobrand->mock('_fetch_features', sub { [ { "ms:parks" => { "ms:SITE_CODE" => 'COMMONS' } } ] });
                $mech->get_ok("/report/new/ajax?longitude=-0.254369&latitude=51.427796");
                $mech->content_contains('Litter');
                $mech->content_lacks('Graffiti');
            }
        };
        subtest "report on Kingston Cobrand from Merton is not permitted if not Commons Extension" => sub {
            $mech->host("merton.fixmystreet.com");
            $cobrand->mock('_fetch_features', sub { [] }); # Mock that this isn't the Commons Extension
            $mech->get_ok("/report/new/ajax?longitude=-0.254369&latitude=51.427796");
            $mech->content_contains('That location is not covered by Merton Council');
        };
        subtest "report on Kingston from FMS Cobrand if not on Commons Extension only has Kingston categories" => sub {
            $mech->host("www.fixmystreet.com");
            $cobrand->mock('_fetch_features', sub { [] }); # Mock that this isn't the Commons Extension
            $mech->get_ok("/report/new/ajax?longitude=-0.254369&latitude=51.427796");
            $mech->content_lacks('Litter');
            $mech->content_contains('Graffiti');
        }
    }
};

sub test_reopen_problem {
    my ($user, $problem) = @_;
    $mech->log_in_ok( $user->email );
    $mech->get_ok('/report/' . $problem->id);
    $mech->content_contains("banner--fixed");
    if ($user->from_body) {
        my $page = HTML::TreeBuilder->new_from_content($mech->content());
        ok (my $select = $page->find('select#state'), 'State selection dropdown exists.');
    } else {
        ok $mech->content_lacks("This problem has not been fixed");
    }
    $mech->log_out_ok;
}

sub test_visit_problem {
    my ($user, $problem) = @_;
    $mech->log_in_ok( $user->email );
    $mech->get_ok('/report/' . $problem->id);
    $mech->content_contains("banner--fixed");
    $mech->log_out_ok;
}

FixMyStreet::override_config {
    ALLOWED_COBRANDS => [ 'merton' ],
    MAPIT_URL => 'http://mapit.uk/',
    COBRAND_FEATURES => {
        anonymous_account => {
            merton => 'anonymous'
        },
    },
    STAGING_FLAGS => { send_reports => 1 },
}, sub {
    subtest 'check open311 inclusion of service value into extra data' => sub {
        $mech->get_ok('/around');
        $mech->submit_form_ok( { with_fields => { pc => 'SM4 5DX', } }, "submit location" );
        $mech->follow_link_ok( { text_regex => qr/skip this step/i, }, "follow 'skip this step' link" );
        $mech->submit_form_ok(
            {
                button      => 'submit_register',
                with_fields => {
                    title         => 'Test Report 2',
                    detail        => 'Test report details.',
                    photo1        => '',
                    name          => 'Joe Bloggs',
                    username_register => 'test-1@example.com',
                    category      => 'Litter',
                }
            },
            "submit good details"
        );
        my $report = FixMyStreet::DB->resultset("Problem")->find({ title => 'Test Report 2'});
        ok $report, "Found the report";
        is $report->get_extra_field_value("service"), 'desktop', 'origin service recorded in extra data too';
    };

    subtest 'anonymous reports have service "unknown"' => sub {
        $mech->get_ok('/around');
        $mech->submit_form_ok( { with_fields => { pc => 'SM4 5DX', } }, "submit location" );
        $mech->follow_link_ok( { text_regex => qr/skip this step/i, }, "follow 'skip this step' link" );
        $mech->submit_form_ok( { with_fields => { category => 'Litter', } }, "submit category");
        $mech->submit_form_ok(
            {
                button => 'report_anonymously',
                with_fields => {
                    title => 'Test Report 3',
                    detail => 'Test report details.',
                    category => 'Litter',
                }
            },
            "submit report anonymously"
        );
        my $report = FixMyStreet::DB->resultset("Problem")->find({ title => 'Test Report 3'});
        ok $report, "Found the report";
        is $report->get_extra_field_value("service"), 'unknown', 'origin service recorded in extra data too';
    };

    subtest 'ensure USRN is added to report when sending over open311' => sub {
        my ($report) = $mech->create_problems_for_body(1, $merton->id, 'Test report', {
            category => 'Litter', cobrand => 'merton',
            latitude => 51.400975, longitude => -0.19655, areas => '2500',
        });
        my ($x, $y) = $report->local_coords;

        my $ukc = Test::MockModule->new('FixMyStreet::Cobrand::Merton');
        $ukc->mock('_fetch_features', sub {
            my ($self, $cfg) = @_;
            return [
                {
                    properties => { usrn => 'USRN1234' },
                    geometry => {
                        type => 'LineString',
                        coordinates => [ [ $x-2, $y+2 ], [ $x+2, $y+2 ] ],
                    }
                },
            ];
        });

        FixMyStreet::Script::Reports::send();
        $report->discard_changes;

        ok $report->whensent, 'report was sent';
        is $report->get_extra_field_value('usrn'), 'USRN1234', 'correct USRN recorded in extra data';
    };

    subtest 'Ezytreev categories send extra attributes but not contributed_by' => sub {
        foreach my $test (
            { category => 'Trees', ezytreev => 1 },
            { category => 'Litter', ezytreev => 0 },
        ) {
            my ($report) = $mech->create_problems_for_body(1, $merton->id, 'Test report', {
                category => $test->{category}, cobrand => 'merton',
                latitude => 51.400975, longitude => -0.19655, areas => '2500',
                extra => { contributed_by => $counciluser->id },
            });
            FixMyStreet::Script::Reports::send();
            my $c = CGI::Simple->new(Open311->test_req_used->content);
            if ($test->{ezytreev}) {
                is $c->param('attribute[title]'), $report->title, 'title included';
                is $c->param('attribute[description]'), $report->detail, 'description included';
                like $c->param('attribute[report_url]'), qr{/report/@{[ $report->id ]}$}, 'report_url included';
                is $c->param('attribute[contributed_by]'), undef, 'contributed_by not included';
            } else {
                is $c->param('attribute[title]'), undef, 'title not included';
                is $c->param('attribute[contributed_by]'), $counciluser->email, 'contributed_by included';
            }
        }
    };
};

subtest "hides duplicate updates from endpoint" => sub {
    my $dt = DateTime->now(formatter => DateTime::Format::W3CDTF->new)->add( minutes => -5 );
    my ($p) = $mech->create_problems_for_body(1, $merton->id, '', { lastupdate => $dt });
    $p->update({ external_id => "merton-" . $p->id });

    my $requests_xml = qq{<?xml version="1.0" encoding="utf-8"?>
    <service_requests_updates>
    <request_update>
    <update_id>UPDATE_1</update_id>
    <service_request_id>SERVICE_ID</service_request_id>
    <status>IN_PROGRESS</status>
    <description>This is a note</description>
    <updated_datetime>UPDATED_DATETIME</updated_datetime>
    </request_update>
    <request_update>
    <update_id>UPDATE_2</update_id>
    <service_request_id>SERVICE_ID</service_request_id>
    <status>IN_PROGRESS</status>
    <description>This is a note</description>
    <updated_datetime>UPDATED_DATETIME</updated_datetime>
    </request_update>
    </service_requests_updates>
    };

    my $update_dt = DateTime->now(formatter => DateTime::Format::W3CDTF->new);

    $requests_xml =~ s/SERVICE_ID/merton-@{[$p->id]}/g;
    $requests_xml =~ s/UPDATED_DATETIME/$update_dt/g;

    my $o = Open311->new( jurisdiction => 'mysociety', endpoint => 'http://example.com');
    Open311->_inject_response('/servicerequestupdates.xml', $requests_xml);

    my $update = Open311::GetServiceRequestUpdates->new(
        system_user => $counciluser,
        current_open311 => $o,
        current_body => $merton,
    );
    FixMyStreet::override_config {
        ALLOWED_COBRANDS => 'merton',
    }, sub {
        $update->process_body;
    };

    $p->discard_changes;
    is $p->comments->search({ state => 'confirmed' })->count, 1;
};

subtest 'Does not send updates on now-email categories' => sub {
    # Create a report that had been sent via Open311 but is now email (default Other category)
    my ($p) = $mech->create_problems_for_body(1, $merton->id, 'Title', {
        whensent => \'current_timestamp',
        send_method_used => 'Open311',
        external_id => 'EXT',
    });
    my $comment = $mech->create_comment_for_problem($p, $p->user, 'Name', 'Text', 't', 'confirmed');

    FixMyStreet::override_config {
        ALLOWED_COBRANDS => 'merton',
    }, sub {
        my $updates = Open311::PostServiceRequestUpdates->new();
        $updates->send;
    };

    $comment->discard_changes;
    is $comment->send_fail_count, 0, "comment sending not attempted";
    is $comment->send_state, 'skipped', "skipped sending comment";
};

subtest 'Does not send updates on Ezytreev categories' => sub {
    my ($p) = $mech->create_problems_for_body(1, $merton->id, 'Title', {
        whensent => \'current_timestamp',
        send_method_used => 'Open311',
        external_id => 'ezytreev-123',
        category => 'Trees'
    });
    my $comment = $mech->create_comment_for_problem($p, $p->user, 'Name', 'Text', 't', 'confirmed');

    FixMyStreet::override_config {
        ALLOWED_COBRANDS => 'merton',
    }, sub {
        my $updates = Open311::PostServiceRequestUpdates->new();
        $updates->send;
    };

    $comment->discard_changes;
    is $comment->send_fail_count, 0, "comment sending not attempted";
    is $comment->send_state, 'skipped', "skipped sending comment";
};

subtest 'Dashboard CSV extra columns' => sub {
  my $UPLOAD_DIR = tempdir( CLEANUP => 1 );
  FixMyStreet::override_config {
    ALLOWED_COBRANDS => 'merton',
    MAPIT_URL => 'http://mapit.uk/',
    PHOTO_STORAGE_OPTIONS => {
        UPLOAD_DIR => $UPLOAD_DIR,
    },
  }, sub {
    my $role = FixMyStreet::DB->resultset("Role")->create({ body => $merton, name => 'Role A' });
    $counciluser->add_to_roles($role);

    $problem1->update_extra_field({ name => 'ParkName', value => 'Lavender Park' });
    $problem1->update_extra_field({ name => 'uprn', value => '48100068' });
    $problem1->update;

    my ($garden) = $mech->create_problems_for_body(1, $merton->id, 'Garden Subscription', {
        areas => ",2500,", category => 'Garden Subscription', cobrand => 'merton',
        user => $normaluser, uprn => 1000000002,
    });
    $garden->set_extra_metadata(contributed_by => $counciluser->id, payment_reference => 'ref123');
    $garden->set_extra_fields(
        { name => 'payment_method', value => 'csc' },
        { name => 'payment', value => 2000 },
        { name => 'pro_rata', value => 1000 },
        { name => 'admin_fee', value => 500 },
        { name => 'Paid_Container_Type', value => 39 },
        { name => 'current_containers', value => 1 },
        { name => 'Paid_Container_Quantity', value => 2 },
    );
    $garden->update;

    $mech->log_in_ok( $superuser->email );
    foreach my $pregenerated (0, 1) {
        FixMyStreet::Script::CSVExport::process(dbh => FixMyStreet::DB->schema->storage->dbh) if $pregenerated;
        $mech->get_ok('/dashboard?export=1');
        $mech->content_contains('"Report ID",Title,Detail,"User Name",Category,Created,Confirmed,Acknowledged,Fixed,Closed,Status,Latitude,Longitude,Query,Ward,Easting,Northing,"Report URL","Device Type","Site Used","Reported As","Park name","Park UPRN",UPRN,"User Email","User Phone","Staff User","Staff Role","Payment method","Payment reference",Payment,"Pro rata payment","Admin fee","Subscription container","Bin count declared","Subscription quantity"');
        $mech->content_contains('"Lavender Park",48100068,,' . $normaluser->email . ',+447123456789,,,,,,,,,,');
        $mech->content_contains(',,,1000000002,' . $normaluser->email . ',+447123456789,' . $counciluser->email . ',"Role A",csc,ref123,2000,1000,500,39,1,2');
    }
  }
};

package SOAP::Result;
sub result { return $_[0]->{result}; }
sub fault { }
sub new { my $c = shift; bless { @_ }, $c; }

package main;

subtest 'updating of waste reports' => sub {
    my $date = DateTime->now->subtract(days => 1)->strftime('%Y-%m-%dT%H:%M:%SZ');
    my $integ = Test::MockModule->new('SOAP::Lite');
    $integ->mock(call => sub {
        my ($cls, @args) = @_;
        my $method = $args[0]->name;
        if ($method eq 'GetEvent') {
            my ($key, $type, $value) = ${$args[3]->value}->value;
            my $external_id = ${$value->value}->value->value;
            my ($waste, $event_state_id, $resolution_code) = split /-/, $external_id;
            my $data = [];
            return SOAP::Result->new(result => {
                Guid => $external_id,
                EventStateId => $event_state_id,
                EventTypeId => '1636',
                LastUpdatedDate => { OffsetMinutes => 60, DateTime => $date },
                ResolutionCodeId => $resolution_code,
                Data => { ExtensibleDatum => $data },
            });
        } elsif ($method eq 'GetEventType') {
            return SOAP::Result->new(result => {
                Workflow => { States => { State => [
                    { CoreState => 'New', Name => 'New', Id => 19182 },
                    { CoreState => 'Pending', Name => 'Allocated to Crew', Id => 19183 },
                    { CoreState => 'Closed', Name => 'Partially Completed', Id => 19186 },
                    { CoreState => 'Closed', Name => 'Completed', Id => 19184 },
                    { CoreState => 'Closed', Name => 'Not Completed', Id => 19185 },
                    { CoreState => 'Cancelled', Name => 'Cancelled', Id => 19187 },
                ] } },
            });
        } else {
            is $method, 'UNKNOWN';
        }
    });

    my ($report) = $mech->create_problems_for_body(1, $merton->id, 'Bulky collection', {
        confirmed => \'current_timestamp',
        user => $normaluser,
        category => 'Bulky collection',
        cobrand_data => 'waste',
        non_public => 1,
        extra => { payment_reference => 'reference' },
    });
    FixMyStreet::override_config {
        ALLOWED_COBRANDS => 'merton',
        COBRAND_FEATURES => {
            echo => { merton => {
                url => 'https://www.example.org/',
                receive_action => 'action',
                receive_username => 'un',
                receive_password => 'password',
            } },
            waste => { merton => 1 }
        },
    }, sub {
        $mech->clear_emails_ok;
        $normaluser->create_alert($report->id, { cobrand => 'merton', whensubscribed => $date });
        my $in = $mech->echo_notify_xml('waste-19187-', 1636, 19187, '', 'FMS-' . $report->id);
        my $mech2 = $mech->clone;
        $mech2->host('merton.example.org');

        $mech2->post('/waste/echo', Content_Type => 'text/xml', Content => $in);
        is $report->comments->count, 1, 'A new update';
        $report->discard_changes;
        is $report->state, 'cancelled', 'A state change';
        FixMyStreet::Script::Alerts::send_updates();
        my $email = $mech->get_text_body_from_email;
        like $email, qr/Cancelled/;

        $report->update({ state => 'cancelled' });

        $mech2->post('/waste/echo', Content_Type => 'text/xml', Content => $in);
        is $report->comments->count, 1, 'No new update';
        $report->discard_changes;
        is $report->state, 'cancelled', 'No state change';
        FixMyStreet::Script::Alerts::send_updates();
        $mech->email_count_is(0);
    };
};

done_testing;
