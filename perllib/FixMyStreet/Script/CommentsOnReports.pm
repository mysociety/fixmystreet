package FixMyStreet::Script::CommentsOnReports;

use v5.14;
use Path::Tiny;
use warnings;
use FixMyStreet::DB;
use DateTime;
use FixMyStreet::Email;
use IO::String;

sub send {
    my $args = shift;

    my $body = FixMyStreet::DB->resultset("Body")->search({ name => $args->{council_name} })->first;
    die 'No body named ' . $args->{council_name} . ' found' unless $body;

    my $parser = FixMyStreet::DB->schema->storage->datetime_parser;
    my $start = $parser->format_datetime(DateTime->today);
    my $end = $parser->format_datetime(DateTime->today->subtract( days => 7));
    my $params = {
                  'me.cobrand_data' => '',
                  'comments.text' => { '!=' => '' },
                  'comments.state' => 'confirmed',
                  '-or' => [
                            'comments.extra' => undef,
                            '-not' => { 'comments.extra' => { '\?' => 'is_body_user'} },
                           ],
                  '-and' => [
                          'comments.created' => { '<' => $start },
                          'comments.created' => { '>' => $end },
                         ],
                 };

    my $rs = FixMyStreet::DB->resultset("Problem")->to_body($body->id)->search( $params, { prefetch => 'comments' } );

    my $data = '';
    my $handle = IO::String->new($data);
    binmode $handle, ":encoding(UTF-8)";
    my $csv = Text::CSV->new({ binary => 1, eol => "\n" });
    $csv->print($handle, [ 'URL', 'Category', 'Current report state', 'Commenter name', 'Comment Confirmed', 'Comment text']);

    my @row;
    while (my $report = $rs->next) {
        for my $comment ($report->comments) {
            push @row, 'https://report.brent.gov.uk/report/' . $report->id;
            push @row, $report->category;
            push @row, $report->state;
            push @row, $comment->name;
            push @row, $comment->confirmed;
            push @row, $comment->text;
            $csv->print($handle, \@row);
            @row = ();
        };
    };

    $handle->close;
    my $email_message = $args->{subject} . "\n\n" . $args->{message_body};
    my $headers = { 'To' => $args->{send_to}, 'From' => FixMyStreet->config('DO_NOT_REPLY_EMAIL'), '_body_' => "Subject: " . $email_message, '_attachments_' => [{
        body => $data,
        attributes => {
            filename => 'Report_Comments.csv',
            content_type => 'text/csv',
            encoding => 'base64',
            name => 'Report Comments.csv',
        }}]};

    my $email = FixMyStreet::Email::construct_email($headers);
    my $result = FixMyStreet::Email::Sender->try_to_send($email);
}

1;
