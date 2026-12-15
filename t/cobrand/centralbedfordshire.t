use CGI::Simple;
use Test::MockModule;
use Test::MockTime qw(:all);
use File::Temp 'tempdir';
use FixMyStreet::TestMech;
use FixMyStreet::Script::Alerts;
use FixMyStreet::Script::Reports;
use Open311::GetServiceRequestUpdates;
use Open311::PostServiceRequestUpdates;
use Catalyst::Test 'FixMyStreet::App';
use FixMyStreet::Script::CSVExport;

FixMyStreet::App->log->disable('info');
END { FixMyStreet::App->log->enable('info'); }

use_ok 'FixMyStreet::Cobrand::CentralBedfordshire';

my $ukc = Test::MockModule->new('FixMyStreet::Cobrand::UKCouncils');
$ukc->mock('_fetch_features', sub {
    my ($self, $cfg, $x, $y) = @_;
    is 1, ($y == 238194 || $y == 238726), 'Correct latitude';
    return [
        {
            properties => { usrn => 'Road ID', name => 'A Street, Hyde, Central Bedfordshire' },
            geometry => {
                type => 'LineString',
                coordinates => [ [ $x-2, $y+2 ], [ $x+2, $y+2 ] ],
            }
        },
    ];
});

my $mech = FixMyStreet::TestMech->new;

my $body = $mech->create_body_ok(21070, 'Central Bedfordshire Council', {
    send_method => 'Open311', api_key => 'key', 'endpoint' => 'e', 'jurisdiction' => 'j', cobrand => 'centralbedfordshire', send_comments => 1, blank_updates_permitted => 1 });
$mech->create_contact_ok(body_id => $body->id, category => 'Bridges', email => "BRIDGES");
$mech->create_contact_ok(body_id => $body->id, category => 'Cleaning Contract Reports', email => "CLEANING");
$mech->create_contact_ok(body_id => $body->id, category => 'Potholes', email => "POTHOLES");
$mech->create_contact_ok(body_id => $body->id, category => 'Jadu', email => "Jadu");
$mech->create_contact_ok(body_id => $body->id, category => 'Fly Tipping', email => 'Jadu-fly-tipping');

my $normal_user = $mech->create_user_ok('test@example.net', name => 'Normal User');
my $staffuser = $mech->create_user_ok('counciluser@example.com', name => 'Council User',
    from_body => $body, password => 'password');
$staffuser->user_body_permissions->create({ body => $body, permission_type => 'view_dashboard' });
$body->update({ comment_user_id => $staffuser->id });

my ($report) = $mech->create_problems_for_body(1, $body->id, 'Test Report', {
    category => 'Bridges', cobrand => 'centralbedfordshire',
    latitude => 52.030695, longitude => -0.357033, areas => ',117960,11804,135257,148868,21070,37488,44682,59795,65718,83582,',
});

FixMyStreet::override_config {
    ALLOWED_COBRANDS => [ 'centralbedfordshire' ],
    MAPIT_URL => 'http://mapit.uk/',
    STAGING_FLAGS => { send_reports => 1, skip_checks => 0 },
    COBRAND_FEATURES => {
        open311_email => { centralbedfordshire => {
            Potholes => 'potholes@example.org',
        } }
    },
}, sub {

    subtest 'cobrand displays council name' => sub {
        ok $mech->host("centralbedfordshire.fixmystreet.com"), "change host to centralbedfordshire";
        $mech->get_ok('/');
        $mech->content_contains('Central Bedfordshire');
    };

    subtest 'cobrand displays council name' => sub {
        $mech->get_ok('/reports/Central+Bedfordshire');
        $mech->content_contains('Central Bedfordshire');
    };

    subtest 'Correct NSGRef parameters for Open311' => sub {
        $report->set_extra_fields({ name => 'UnitID', value => 'Asset 123' });
        $report->update;
        FixMyStreet::Script::Reports::send();
        my $req = Open311->test_req_used;
        my $c = CGI::Simple->new($req->content);
        is $c->param('service_code'), 'BRIDGES';
        is $c->param('attribute[NSGRef]'), 'Road ID';
        is $c->param('attribute[street_name]'), 'A Street, Hyde';
        is $c->param('attribute[title]'),  $report->title;
        (my $c_description = $c->param('attribute[description]')) =~ s/\r\n/\n/g;
        is $c_description, $report->detail . "\n\nUnit ID: Asset 123";
        is $c->param('attribute[report_url]'),  "http://centralbedfordshire.example.org/report/" . $report->id;
        like $c->param('description'), qr/Unit ID: Asset 123/, 'But is included in description';

        $mech->email_count_is(1);
        $report->discard_changes;
        like $mech->get_text_body_from_email, qr/reference number is @{[$report->external_id]}/;
        unlike $report->detail, qr/Unit ID: Asset 123/, 'Asset ID not left in description';
    };

    subtest 'External ID is shown on report page' => sub {
        $mech->get_ok('/report/' . $report->id);
        $mech->content_contains("Council ref:&nbsp;" . $report->external_id);
    };

    subtest "it doesn't show old reports on the cobrand" => sub {
        $mech->create_problems_for_body(1, $body->id, 'An old problem made before Central Beds FMS launched', {
            state => 'fixed - user',
            created => '2018-12-25 09:00',
            confirmed => '2018-12-25 09:00',
            lastupdate => '2018-12-25 09:00',
            latitude => 52.030692,
            longitude => -0.357032
        });

        $mech->get_ok('/reports/Central+Bedfordshire');
        $mech->content_lacks('An old problem made before Central Beds FMS launched');
    };

    subtest "it sends email as well as Open311 submission" => sub {
        my ($report2) = $mech->create_problems_for_body(1, $body->id, 'Another Report', {
            category => 'Potholes', cobrand => 'centralbedfordshire',
            latitude => 52.030695, longitude => -0.357033, areas => ',117960,11804,135257,148868,21070,37488,44682,59795,65718,83582,',
        });

        FixMyStreet::Script::Reports::send();
        my $req = Open311->test_req_used;
        my $c = CGI::Simple->new($req->content);
        is $c->param('service_code'), 'POTHOLES';

        $mech->email_count_is(2);
        $report2->discard_changes;
        my @emails = $mech->get_email;
        my$body = $mech->get_text_body_from_email($emails[0]);
        like $body, qr/A user of FixMyStreet has submitted the following report/;
        like $body, qr(http://centralbedfordshire.example.org/report/@{[$report2->id]});

        like $mech->get_text_body_from_email($emails[1]), qr/reference number is @{[$report2->external_id]}/;

    };

    subtest 'Jadu fly tipping report is closed automatically' => sub {
        my ($report_flytipping) = $mech->create_problems_for_body(
            1,
            $body->id,
            'Jadu Fly Tipping',
            {   category  => 'Fly Tipping',
                cobrand   => 'centralbedfordshire',
                latitude  => 52.030695,
                longitude => -0.357033,
                areas     =>
                    ',117960,11804,135257,148868,21070,37488,44682,59795,65718,83582,',
            }
        );

        FixMyStreet::Script::Reports::send();

        $report_flytipping->discard_changes;
        is $report_flytipping->state, 'closed';
        my $req = Open311->test_req_used;
        my $c = CGI::Simple->new($req->content);
        is $c->param('attribute[NSGRef]'), 'Road ID';
        is $c->param('attribute[street_name]'), 'A Street, Hyde';

        my $comments = $report_flytipping->comments;
        is $comments->count, 1;
        like $comments->first->text, qr/this report will now be automatically closed on FixMyStreet/;
    };
};

FixMyStreet::override_config {
    ALLOWED_COBRANDS => [ 'centralbedfordshire' ],
    MAPIT_URL => 'http://mapit.uk/',
    STAGING_FLAGS => { send_reports => 1, skip_checks => 0 },
}, sub {
    subtest 'It only shows the second queue change update' => sub {
        my $requests_xml = qq{<?xml version="1.0" encoding="utf-8"?>
<service_requests_updates>
<request_update>
<update_id>UPDATE_ID</update_id>
<service_request_id>CBeds123</service_request_id>
<status>UNCHANGED</status>
<external_status_code>CS_CHANGE_QUEUE</external_status_code>
<description></description>
<updated_datetime>2026-03-09T15:00:00Z</updated_datetime>
</request_update>
</service_requests_updates>
};
        my $o = Open311->new( jurisdiction => 'mysociety', endpoint => 'http://example.com', extended_statuses => 1 );
        my $update = Open311::GetServiceRequestUpdates->new({
            start_date => DateTime->new(year => 2026, month => 3, day => 9, hour => 12),
            end_date => DateTime->new(year => 2026, month => 3, day => 9, hour => 18),
        });
        FixMyStreet::DB->resultset("ResponseTemplate")->create({
            body => $body,
            external_status_code => 'CS_CHANGE_QUEUE',
            state => '',
            title => 'title',
            text => 'response template text',
            auto_response => 1,
        });
        $report->update({ external_id => 'CBeds123' });

        my ($local_requests_xml, $count);
        for (qw(first second third)) {
            ($local_requests_xml = $requests_xml) =~ s/UPDATE_ID/$_/;
            Open311->_inject_response('/servicerequestupdates.xml', $local_requests_xml);
            $update->fetch($o);

            is $report->comments->count, ++$count, 'comment count';
            my $c = FixMyStreet::DB->resultset('Comment')->search({ external_id => $_ })->first;
            is $c->text, 'response template text', 'text correct';
            is $c->problem_state, 'confirmed';
            is $c->state, $_ eq 'second' ? 'confirmed': 'hidden';
            is $c->send_state, 'processed', 'marked as processed so not resent';
        }

        $report->comments->delete;
    };

    subtest "it doesn't send report logged or update emails for Jadu categories" => sub {
        $mech->clear_emails_ok();

        $mech->log_in_ok( $normal_user->email );
        $mech->get_ok('/report/new?latitude=52.03553&longitude=-0.36067');
        $mech->submit_form_ok({
            with_fields => {
                title => 'Jadu no emails test.',
                detail => 'Jadu no emails test detail.',
                category => 'Jadu',
            }
        });

        FixMyStreet::Script::Reports::send();
        $mech->email_count_is(0);

        my $report = FixMyStreet::DB->resultset('Problem')->find( { title => "Jadu no emails test." } );
        FixMyStreet::DB->resultset('Comment')->find_or_create(
            {
                problem_id => $report->id,
                user_id    => $staffuser->id,
                name       => 'Staff',
                mark_fixed => 'false',
                text       => 'This is some update text',
                state      => 'confirmed',
            }
        );
        FixMyStreet::Script::Alerts::send_updates();
        $mech->email_count_is(0);
    };
};


subtest "it still shows old reports on fixmystreet.com" => sub {
    FixMyStreet::override_config {
        MAPIT_URL => 'http://mapit.uk/',
        ALLOWED_COBRANDS => 'fixmystreet',
    }, sub {
        $mech->get_ok('/reports/Central+Bedfordshire?status=fixed');
        $mech->content_contains('An old problem made before Central Beds FMS launched');
    };
};

for my $cobrand ( "centralbedfordshire", "fixmystreet") {
    subtest "Doesn't allow update to change report status on $cobrand cobrand" => sub {
        FixMyStreet::override_config {
            ALLOWED_COBRANDS => $cobrand,
            COBRAND_FEATURES => {
                update_states_disallowed => {
                    fixmystreet => {
                        "Central Bedfordshire" => 1,
                    },
                    centralbedfordshire => 1,
                }
            },
        }, sub {
            $report->update({ state => "confirmed" });
            $mech->get_ok('/report/' . $report->id);
            $mech->content_lacks('form_fixed');

            $report->update({ state => "closed" });
            $mech->get_ok('/report/' . $report->id);
            $mech->content_lacks('form_reopen');
        };
    };
}

subtest "Skips sending Aurora updates without text" => sub {
    my ($report) = $mech->create_problems_for_body(1, $body->id, 'Test Report', {
        latitude => 52.030695,
        longitude => -0.357033,
        areas => ',117960,11804,135257,148868,21070,37488,44682,59795,65718,83582,',
        category => 'Bridges',
        cobrand => 'centralbedfordshire',
        send_method_used => 'Open311',
        whensent => 'now()',
        send_state => 'sent',
        external_id => '456',
    });
    my $comment = FixMyStreet::DB->resultset('Comment')->find_or_create( {
        problem_state => 'unable to fix',
        problem_id => $report->id,
        user_id    => $staffuser->id,
        name       => 'User',
        mark_fixed => 'f',
        text       => "",
        state      => 'confirmed',
        confirmed  => 'now()',
        anonymous  => 'f',
    } );
    FixMyStreet::override_config {
        ALLOWED_COBRANDS => 'centralbedfordshire',
    }, sub {
        my $updates = Open311::PostServiceRequestUpdates->new();
        $updates->send;
    };

    $comment->discard_changes;
    is $comment->send_fail_count, 0, "comment sending not attempted";
    is $comment->send_state, 'skipped', "skipped sending comment";
};

subtest 'check geolocation overrides' => sub {
    my $cobrand = FixMyStreet::Cobrand::CentralBedfordshire->new;
    foreach my $test (
        { query => 'Clifton', town => 'Bedfordshire' },
        { query => 'Fairfield', town => 'Bedfordshire' },
    ) {
        my $res = $cobrand->disambiguate_location($test->{query});
        is $res->{town}, $test->{town}, "Town matches $test->{town}";
    }
};


subtest 'Dashboard CSV extra columns' => sub {
    my $UPLOAD_DIR = tempdir( CLEANUP => 1 );
    $mech->log_in_ok( $staffuser->email );
    $report->update_extra_field({ name => 'Type', value => ['Furniture', 'Bin bags'] });
    $report->update_extra_field({ name => 'Issue', value => 'Cobwebs' });
    $report->update_extra_field({ name => 'Location', value => 'Internal' });
    $report->update_extra_field({ name => 'NSGRef', value => '123' });
    $report->update_extra_field({ name => 'street_name', value => 'A Road' });
    $report->update;
    my ($cleaning) = $mech->create_problems_for_body(1, $body->id, 'Cleaning Test Report', {
        category => 'Cleaning Contract Reports', cobrand => 'centralbedfordshire',
        latitude => 52.030695, longitude => -0.357033, areas => ',117960,11804,135257,148868,21070,37488,44682,59795,65718,83582,',
    });
    $cleaning->update_extra_field({ name => 'Issue', value => 'Cobwebs' });
    $cleaning->update_extra_field({ name => 'NSGRef', value => '456' });
    $cleaning->update_extra_field({ name => 'street_name', value => 'A Street' });
    $cleaning->update;
    FixMyStreet::override_config {
        MAPIT_URL => 'http://mapit.uk/',
        ALLOWED_COBRANDS => 'centralbedfordshire',
        PHOTO_STORAGE_OPTIONS => { UPLOAD_DIR => $UPLOAD_DIR },
    }, sub {
        $mech->get_ok('/dashboard?export=1');
        $mech->content_contains('"Site Used","Reported As",CRNo,"Fly-tipping location","Fly-tipping types","Cleaning types",USRN,Street');
        $mech->content_contains('centralbedfordshire,,' . $report->external_id . ',Internal,"Bin bags;Furniture",,123,"A Road"');
        $mech->content_contains(',centralbedfordshire,,,,,Cobwebs,456,"A Street"');
        FixMyStreet::Script::CSVExport::process(dbh => FixMyStreet::DB->schema->storage->dbh);
        $mech->get_ok('/dashboard?export=1');
        $mech->content_contains('"Site Used","Reported As",CRNo,"Fly-tipping location","Fly-tipping types","Cleaning types",USRN,Street');
        $mech->content_contains('centralbedfordshire,,' . $report->external_id . ',Internal,"Bin bags;Furniture",,123,"A Road"');
        $mech->content_contains(',centralbedfordshire,,,,,Cobwebs,456,"A Street"');
    }
};


done_testing();
