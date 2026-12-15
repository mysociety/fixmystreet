package Open311::GetUpdates;

use List::MoreUtils qw(natatime);
use Moo;
extends 'Open311::UpdatesBase';

use Open311;

has '+send_comments_flag' => ( default => 0 );
has ext_to_int_map => ( is => 'rw' );

has open => ( is => 'ro' );

has report_criteria => ( is => 'lazy', default => sub {
    my @states = $_[0]->open
        ? FixMyStreet::DB::Result::Problem->open_states()
        : FixMyStreet::DB::Result::Problem->visible_states();
    return {
        state => \@states,
        external_id => { '!=', '' },
    };
});

sub process_body {
    my ($self) = @_;

    my $reports = $self->schema->resultset('Problem')
        ->to_body($self->current_body)
        ->search($self->report_criteria);

    my @reports = $reports->all;
    $self->update_reports(\@reports);
}

sub update_reports {
    my ( $self, $reports ) = @_;
    return unless @$reports;

    my $it = natatime 500, @$reports;
    my @requests;
    while (my @batch = $it->()) {
        my $requests = $self->current_open311->get_service_requests( {
            report_ids => [ map { $_->external_id } @batch ],
        } );
        push @requests, @$requests;
    }

    $self->ext_to_int_map({ map { $_->external_id => $_ } @$reports });
    for my $request (@requests) {
        $request->{description} = $request->{status_notes};

        my $p = $self->find_problem($request) or next;
        # Can do a better check for our fetching of Dudley updates
        if ($self->current_body->name eq 'Dudley Borough Council' && $request->{account_id}) {
            $request->{update_id} = $request->{account_id};
            my $c = $p->comments->search( { external_id => $request->{update_id} } );
            next if $c->first;
        } else {
            next if $request->{comment_time} < $p->lastupdate;
            # But what if update at our end later than update their end...
        }

        $self->process_update($request, $p);
    }
}

sub _find_problem {
    my ($self, $criteria) = @_;
    my $problem = $self->ext_to_int_map->{$criteria->{external_id}};
    return $problem;
}

1;
