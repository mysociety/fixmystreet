use FixMyStreet;
BEGIN { FixMyStreet->test_mode(1); }

package FixMyStreet::Cobrand::Tester;

use parent 'FixMyStreet::Cobrand::FixMyStreet';

sub open311_config {
    my ($self, $row, $h, $params, $contact) = @_;
    $params->{multi_photos} = 1;
    $params->{upload_files} = 1;
}

package main;

use CGI::Simple;
use Path::Tiny;
use Test::MockModule;
use Test::Warn;
use FixMyStreet::Script::Reports;
use FixMyStreet::TestMech;
my $mech = FixMyStreet::TestMech->new;

my $user = $mech->create_user_ok( 'eh@example.com' );
my $body = $mech->create_body_ok( 2342, 'East Hertfordshire Council', { cobrand => 'eastherts' });
my $contact = $mech->create_contact_ok( body_id => $body->id, category => 'Potholes', email => 'POT' );
$contact->set_extra_fields(
    { code => 'easting', datatype => 'number' },
    { code => 'northing', datatype => 'number' },
    { code => 'multi', datatype => 'multivaluelist', values => [ { name => "A", key => "A" }, { name => "B", key => "B" }] },
    { code => 'fixmystreet_id', datatype => 'number' },
);
$contact->update;

my ($report) = $mech->create_problems_for_body( 1, $body->id, 'Test', {
    cobrand => 'fixmystreet',
    category => 'Potholes',
    user => $user,
});

subtest 'testing Open311 behaviour', sub {
    $body->update( { send_method => 'Open311', endpoint => 'http://endpoint.example.com', jurisdiction => 'FMS', api_key => 'test' } );
    FixMyStreet::override_config {
        STAGING_FLAGS => { send_reports => 1 },
        ALLOWED_COBRANDS => [ 'fixmystreet' ],
        MAPIT_URL => 'http://mapit.uk/',
    }, sub {
        FixMyStreet::Script::Reports::send();
    };
    $report->discard_changes;
    ok $report->whensent, 'Report marked as sent';
    is $report->send_method_used, 'Open311', 'Report sent via Open311';
    is $report->external_id, 248, 'Report has right external ID';

    my $req = Open311->test_req_used;
    my $c = CGI::Simple->new($req->content);
    is $c->param('attribute[easting]'), 529025, 'Request had easting';
    is $c->param('attribute[northing]'), 179716, 'Request had northing';
    is $c->param('attribute[fixmystreet_id]'), $report->id, 'Request had correct ID';
    is $c->param('jurisdiction_id'), 'FMS', 'Request had correct jurisdiction';
};

my ($photo_report) = $mech->create_problems_for_body( 1, $body->id, 'Test', {
    cobrand => 'fixmystreet',
    category => 'Potholes',
    user => $user,
});
my $sample_file = path(__FILE__)->parent->parent->child("app/controller/sample.jpg");
my $UPLOAD_DIR = File::Temp->newdir();
my @files = map { $_ x 40 . ".jpeg" } (1..3);
$sample_file->copy(path($UPLOAD_DIR, $_)) for @files;
$photo_report->photo(join(',', @files));
$photo_report->update;

subtest 'test report with multiple photos only sends one', sub {
    $body->update( { send_method => 'Open311', endpoint => 'http://endpoint.example.com', jurisdiction => 'FMS', api_key => 'test' } );

    FixMyStreet::override_config {
        STAGING_FLAGS => { send_reports => 1 },
        ALLOWED_COBRANDS => [ 'fixmystreet' ],
        MAPIT_URL => 'http://mapit.uk/',
        PHOTO_STORAGE_BACKEND => 'FileSystem',
        PHOTO_STORAGE_OPTIONS => {
            UPLOAD_DIR => $UPLOAD_DIR,
        },
    }, sub {
        FixMyStreet::Script::Reports::send();
    };
    $photo_report->discard_changes;
    ok $photo_report->whensent, 'Report marked as sent';
    is $photo_report->send_method_used, 'Open311', 'Report sent via Open311';
    is $photo_report->external_id, 248, 'Report has right external ID';

    my $req = Open311->test_req_used;
    my $c = CGI::Simple->new($req->content);
    is $c->param('attribute[easting]'), 529025, 'Request had easting';
    is $c->param('attribute[northing]'), 179716, 'Request had northing';
    is $c->param('attribute[fixmystreet_id]'), $photo_report->id, 'Request had correct ID';
    is $c->param('jurisdiction_id'), 'FMS', 'Request had correct jurisdiction';
    my @media = $c->param('media_url');
    is_deeply \@media, [
        'http://www.example.org/photo/' . $photo_report->id .'.0.full.jpeg?11111111'
    ], 'One photo in media_url';
};

$photo_report->resend;
$photo_report->cobrand('tester');
$photo_report->update();

subtest 'test sending multiple photos', sub {
    $body->update( { send_method => 'Open311', endpoint => 'http://endpoint.example.com', jurisdiction => 'FMS', api_key => 'test' } );

    FixMyStreet::override_config {
        STAGING_FLAGS => { send_reports => 1 },
        ALLOWED_COBRANDS => [ 'tester' ],
        MAPIT_URL => 'http://mapit.uk/',
        PHOTO_STORAGE_BACKEND => 'FileSystem',
        PHOTO_STORAGE_OPTIONS => {
            UPLOAD_DIR => $UPLOAD_DIR,
        },
    }, sub {
        FixMyStreet::Script::Reports::send();
    };
    $photo_report->discard_changes;
    ok $photo_report->whensent, 'Report marked as sent';
    is $photo_report->send_method_used, 'Open311', 'Report sent via Open311';
    is $photo_report->external_id, 248, 'Report has right external ID';

    my $req = Open311->test_req_used;
    my $c = CGI::Simple->new($req->content);
    my @media = $c->param('media_url');
    is_deeply \@media, [
        'http://www.example.org/photo/' . $photo_report->id .'.0.full.jpeg?11111111',
        'http://www.example.org/photo/' . $photo_report->id .'.1.full.jpeg?22222222',
        'http://www.example.org/photo/' . $photo_report->id .'.2.full.jpeg?33333333'
    ], 'Multiple photos in media_url';
};

$photo_report->resend;
$photo_report->set_extra_fields({ name => 'multi', value => ['A', 'B'] });
$photo_report->update( { non_public => 1 });

subtest 'test sending photos as file uploads along with a multivalue attribute', sub {
    $body->update( { send_method => 'Open311', endpoint => 'http://endpoint.example.com', jurisdiction => 'FMS', api_key => 'test' } );

    FixMyStreet::override_config {
        STAGING_FLAGS => { send_reports => 1 },
        ALLOWED_COBRANDS => [ 'tester' ],
        MAPIT_URL => 'http://mapit.uk/',
        PHOTO_STORAGE_BACKEND => 'FileSystem',
        PHOTO_STORAGE_OPTIONS => {
            UPLOAD_DIR => $UPLOAD_DIR,
        },
    }, sub {
        FixMyStreet::Script::Reports::send();
    };
    $photo_report->discard_changes;
    ok $photo_report->whensent, 'Report marked as sent';

    my $req = Open311->test_req_used;
    my $content = $req->content;
    my $id = $photo_report->id;
    my @filenames = sort ($content =~ /filename="([^"]+)"/g);
    is_deeply \@filenames, [
        "$id.0.full.jpeg",
        "$id.1.full.jpeg",
        "$id.2.full.jpeg",
    ], 'Uploaded photo filenames match media_url pattern';
};

my ($token_report) = $mech->create_problems_for_body( 1, $body->id, 'Test', {
    cobrand => 'fixmystreet',
    category => 'Potholes',
    user => $user,
});

subtest 'token that times out is checked on retry, not sent again', sub {
    $body->update( { send_method => 'Open311', endpoint => 'http://endpoint.example.com', jurisdiction => 'FMS', api_key => 'test' } );
    my $token = 'TOKEN-1';
    FixMyStreet::override_config {
        STAGING_FLAGS => { send_reports => 1 },
        ALLOWED_COBRANDS => [ 'fixmystreet' ],
        MAPIT_URL => 'http://mapit.uk/',
        O311_POLLING_INTERVAL => 0,
        O311_POLLING_MAX_TRIES => 1,
    }, sub {
        Open311->_inject_response('/requests.xml', "<?xml version='1.0' encoding='utf-8'?><service_requests><request><token>$token</token></request></service_requests>");
        Open311->_inject_response("/tokens/$token.xml", '{"code":400,"description":"Not found"}', 400);
        FixMyStreet::Script::Reports::send(0, 0, 1);
        $token_report->discard_changes;
        ok !$token_report->whensent, 'Report not marked as sent';
        is_deeply $token_report->get_extra_metadata('open311_tokens'), { $body->id => $token }, 'Token stored';

        Open311->_inject_response("/tokens/$token.xml", "<?xml version='1.0' encoding='utf-8'?><service_requests><request><service_request_id>SRQ-1</service_request_id><token>$token</token></request></service_requests>");
        FixMyStreet::Script::Reports::send(0, 0, 1);
        $token_report->discard_changes;
        ok $token_report->whensent, 'Report marked as sent';
        is $token_report->external_id, 'SRQ-1', 'Report has ID from token';
        my $req = Open311->test_req_used;
        is $req->uri->path, "/tokens/$token.xml", 'Token checked rather than report sent again';
        ok !$token_report->get_extra_metadata('open311_tokens'), 'Token removed';
    };
};

subtest 'resend clears any stored token', sub {
    $token_report->set_extra_metadata(open311_tokens => { $body->id => 'TOKEN-2' });
    $token_report->resend;
    ok !$token_report->get_extra_metadata('open311_tokens'), 'Token removed';
};

my ($bad_category_report) = $mech->create_problems_for_body( 1, $body->id, 'Test', {
    cobrand => 'fixmystreet',
    category => 'Flytipping',
    user => $user,
});

subtest 'test handles bad category', sub {
    $body->update( { send_method => 'Open311', endpoint => 'http://endpoint.example.com', jurisdiction => 'FMS', api_key => 'test' } );
    FixMyStreet::override_config {
        STAGING_FLAGS => { send_reports => 1 },
        ALLOWED_COBRANDS => [ 'fixmystreet' ],
        MAPIT_URL => 'http://mapit.uk/',
    }, sub {
        FixMyStreet::Script::Reports::send();
    };
    $bad_category_report->discard_changes;
    ok !$bad_category_report->whensent, 'Report not marked as sent';
    like $bad_category_report->send_fail_reason, qr/Category Flytipping does not exist for body/, 'failure message set';
};

subtest 'deferred report does not save fields added for sending', sub {
    my ($deferred_report) = $mech->create_problems_for_body( 1, $body->id, 'Test', {
        cobrand => 'tester',
        category => 'Potholes',
        user => $user,
    });
    my $fields = $deferred_report->get_extra_fields;

    my $tester_mock = Test::MockModule->new('FixMyStreet::Cobrand::Tester', no_auto => 1);
    $tester_mock->mock('open311_pre_send', sub { 'DEFER:Not yet' });

    FixMyStreet::override_config {
        STAGING_FLAGS => { send_reports => 1 },
        ALLOWED_COBRANDS => [ 'tester' ],
        MAPIT_URL => 'http://mapit.uk/',
    }, sub {
        FixMyStreet::Script::Reports::send();
        FixMyStreet::Script::Reports::send(0, 0, 1); # Retry straight away
    };
    $deferred_report->discard_changes;
    ok !$deferred_report->whensent, 'Report not marked as sent';
    is $deferred_report->send_fail_reason, 'Not yet', 'Deferral reason recorded';
    is_deeply $deferred_report->get_extra_fields, $fields, 'Open311 fields not saved to report';
    $deferred_report->delete;
};

my $hounslow = $mech->create_body_ok( 2483, 'Hounslow Highways', { cobrand => 'hounslow' });
my $contact2 = $mech->create_contact_ok( body_id => $hounslow->id, category => 'Graffiti', email => 'GRAF' );
$contact2->set_extra_fields(
    { code => 'easting', datatype => 'number' },
    { code => 'northing', datatype => 'number' },
    { code => 'fixmystreet_id', datatype => 'number' },
);
$contact2->update;

my ($hounslow_report) = $mech->create_problems_for_body( 1, $hounslow->id, 'Test', {
    cobrand => 'hounslow',
    category => 'Graffiti',
    user => $user,
    latitude => 51.482286,
    longitude => -0.328163,
    cobrand => 'hounslow',
});

subtest 'Hounslow sends email upon Open311 submission', sub {
    $hounslow->update( { send_method => 'Open311', endpoint => 'http://endpoint.example.com', jurisdiction => 'hounslow', api_key => 'test' } );
    $mech->clear_emails_ok;
    FixMyStreet::override_config {
        STAGING_FLAGS => { send_reports => 1 },
        ALLOWED_COBRANDS => [ 'hounslow' ],
        MAPIT_URL => 'http://mapit.uk/',
    }, sub {
        FixMyStreet::Script::Reports::send();
    };
    $hounslow_report->discard_changes;
    ok $hounslow_report->whensent, 'Report marked as sent';
    ok $hounslow_report->get_extra_metadata('hounslow_email_sent'), "Enquiries inbox email marked as sent";
    my ($hounslow_email, $user_email) = $mech->get_email;
    my $body = $mech->get_text_body_from_email($hounslow_email);
    like $body, qr/A user of FixMyStreet has submitted the following report/;
    like $body, qr/Category: Graffiti/;
    like $body, qr/Enquiry ref: 248/;
    $body = $mech->get_text_body_from_email($user_email);
    like $body, qr/reference number is 248/;
};


done_testing();
