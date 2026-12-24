it("zooms in when asset layer shown from around page", function() {
    cy.intercept('/report/*').as('show-report');
    cy.intercept('/report/new/ajax*').as('report-ajax');
    cy.intercept('/proxy/camden/wfs*', {fixture: 'camden-trees.xml'}).as('trees-layer');

    cy.visit('http://camden.localhost:3001/_test/setup/camden-report-ours');
    cy.visit('http://camden.localhost:3001/report/1');
    cy.contains('Problems nearby').click();
    cy.get('[href$="/report/1"]').last().click();
    cy.wait('@show-report');
    cy.contains('Report another problem here').click();
    cy.wait('@report-ajax');
    cy.pickCategory('Trees');
    cy.wait('@trees-layer');
    cy.contains('You can pick a');

    cy.visit('http://camden.localhost:3001/_test/teardown/camden-report-ours');
});

it("correctly selects/deselects assets when pin repositioned", function() {
    cy.intercept('/report/new/ajax*').as('report-ajax');
    cy.intercept('/proxy/camden/wfs*', {fixture: 'camden-trees.xml'}).as('trees-layer');

    cy.viewport(320, 568);
    cy.visit('http://camden.localhost:3001/report/new?latitude=51.529432&longitude=-0.124514&zoom=5');
    cy.wait('@report-ajax');
    cy.get('#mob_ok').click();
    cy.pickCategory('Trees');
    cy.wait('@trees-layer');
    cy.nextPageReporting();
    cy.contains('You can pick a');

    cy.get('.olMapViewport')
        .trigger('mousedown', { which: 1, clientX: 160, clientY: 284 })
        .trigger('mousemove', { which: 1, clientX: 250, clientY: 150})
        .trigger('mouseup', { which: 1, clientX: 250, clientY: 150});
    cy.wait('@trees-layer');
    cy.get('.map-mobile-report-button:visible').click();
    cy.contains('You have selected tree');

    cy.get('.olMapViewport')
        .trigger('mousedown', { which: 1, clientX: 250, clientY: 150 })
        .trigger('mousemove', { which: 1, clientX: 350, clientY: 150})
        .trigger('mouseup', { which: 1, clientX: 350, clientY: 150});
    cy.wait('@trees-layer');
    cy.get('.map-mobile-report-button:visible').click();
    cy.contains('You can pick a');
});
