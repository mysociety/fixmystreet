(function(){

if (!fixmystreet.maps) {
    return;
}

function create_rule(fn, style) {
    var opts = {
        filter: new OpenLayers.Filter.FeatureId({
            type: OpenLayers.Filter.Function,
            evaluate: fn
        })
    };
    if (style) {
        opts.symbolizer = style;
    }
    return new OpenLayers.Rule(opts);
}

function test_layer_typename(f, body, type) {
    return f && f.body == body && f.http_options && f.http_options.params && f.http_options.params.TYPENAME == type;
}

// ArcGIS wants to receive the bounding box as a 'geometry' parameter, not 'bbox'
var arcgis_format = new OpenLayers.Format.QueryStringFilter();
OpenLayers.Protocol.ArcgisHTTP = OpenLayers.Class(OpenLayers.Protocol.HTTP, {
    filterToParams: function(filter, params) {
        params = arcgis_format.write(filter, params);
        params.geometry = params.bbox;
        delete params.bbox;
        return params;
    },
    CLASS_NAME: "OpenLayers.Protocol.ArcgisHTTP"
});

/* Aberdeenshire */

fixmystreet.assets.aberdeenshire = {};

function aberdeenshire_community_bin(f) {
    return f && f.attributes && f.attributes.feature_type_code === "GRCB";
}
function aberdeenshire_bin(f) {
    return !aberdeenshire_community_bin(f);
}

var aberdeenshire_bin_default_style = new OpenLayers.Style({
    fillColor: "#868686",
    fillOpacity: 0.6,
    strokeColor: "#000000",
    strokeOpacity: 0.8,
    strokeWidth: 2,
    pointRadius: 4
});
var aberdeenshire_rule_bin_owned = create_rule(aberdeenshire_bin, {
    fillColor: "#FFFF00",
    pointRadius: 6
});
var aberdeenshire_rule_bin_not_owned = create_rule(aberdeenshire_community_bin);
aberdeenshire_bin_default_style.addRules([ aberdeenshire_rule_bin_owned, aberdeenshire_rule_bin_not_owned ]);

fixmystreet.assets.aberdeenshire.gritbin_stylemap = new OpenLayers.StyleMap({
    'default': aberdeenshire_bin_default_style,
    'select': fixmystreet.assets.style_default_select,
    'hover': new OpenLayers.Style({
        pointRadius: 8,
        cursor: 'pointer'
    })
});

fixmystreet.assets.aberdeenshire.grit_bin_asset_found = function(asset) {
    if (aberdeenshire_community_bin(asset)) {
        var message = "<p>Thank you for contacting us regarding a grit bin.</p> <p>We have reviewed the location provided and can confirm that this grit bin is managed by a local community organisation rather than Aberdeenshire Council.</p>";
        if (asset.attributes.org) {
            message += "<p>The organisation responsible for this grit bin can be contacted at <strong>" + asset.attributes.org + "</strong>";
            if (asset.attributes.email) {
                message += ', email <a href="mailto:' + asset.attributes.email + '">' + asset.attributes.email + '</a>';
            }
            message += ".</p>";
        }
        message += "<p>Any requests relating to the replenishment, maintenance, repair or replacement of this grit bin should be directed to them.</p> <p>Thank you for taking the time to report this matter.</p>";
        asset.layer.fixmystreet.no_asset_message = message;
        fixmystreet.message_controller.asset_not_found.call(this);
    } else {
        fixmystreet.message_controller.asset_found.call(this);
    }
};

/* Bath & NE Somerset */

fixmystreet.assets.banes = {};
fixmystreet.assets.banes.park_asset_details = function() {
    var a = this.attributes;
    return a.description + " " + a.assetid;
};

/* Street lights are included/styled according to their owner. */

var banes_ownernames = [
    "B&NES CAR PARKS",
    "B&NES PARKS",
    "B&NES PROPERTY",
    "B&NES HIGHWAYS"
];

// Some are excluded from the map entirely
var banes_exclude_ownernames = [
    "EXCEPTIONS"
];

function banes_include_feature(f) {
    return f &&
           f.attributes &&
           f.attributes.ownername &&
           OpenLayers.Util.indexOf(banes_exclude_ownernames, f.attributes.ownername) == -1;
}

function banes_owns_feature(f) {
    return f &&
           f.attributes &&
           f.attributes.ownername &&
           OpenLayers.Util.indexOf(banes_ownernames, f.attributes.ownername) > -1 &&
           banes_include_feature(f);
}

function banes_does_not_own_feature(f) {
    return !banes_owns_feature(f) &&
           banes_include_feature(f);
}

var banes_lighting_default_style = new OpenLayers.Style({
    fillColor: "#868686",
    fillOpacity: 0.6,
    strokeColor: "#000000",
    strokeOpacity: 0.6,
    strokeWidth: 2,
    pointRadius: 4,
    title: '${unitdescription} ${unitno}\r\nNot owned by B&NES. Owned by ${ownername}.'
});

var banes_rule_owned = create_rule(banes_owns_feature, {
    fillColor: "#FFFF00",
    pointRadius: 6,
    title: '${unitdescription} ${unitno}',
});
var banes_rule_not_owned = create_rule(banes_does_not_own_feature);

banes_lighting_default_style.addRules([banes_rule_owned, banes_rule_not_owned]);

fixmystreet.assets.banes.lighting_stylemap = new OpenLayers.StyleMap({
    'default': banes_lighting_default_style,
    'select': fixmystreet.assets.style_default_select,
    'hover': new OpenLayers.Style({
        pointRadius: 8,
        cursor: 'pointer'
    })
});

fixmystreet.assets.banes.lighting_asset_details = function() {
    var a = this.attributes;
    return "street: " + a.street + "\n" +
           "owner: " + a.ownername + "\n" +
           "unitno: " + a.unitno + "\n" +
           "lamp: " + a.lamp + "\n" +
           "lampclass: " + a.lampclass + "\n" +
           "description: " + a.unitdescription;
};

var banes_on_road;

fixmystreet.assets.banes.road_actions = {
    found: function(layer) {
        fixmystreet.message_controller.road_found(layer);
        banes_on_road = true;
    },
    not_found: function(layer) {
        var cat = fixmystreet.reporting.selectedCategory().category;
        var asset_item = layer.fixmystreet.cat_map[cat];
        if (asset_item) {
            layer.fixmystreet.asset_item = asset_item;
            fixmystreet.message_controller.road_not_found(layer);
        } else {
            fixmystreet.message_controller.road_found(layer);
        }
        banes_on_road = false;
    }
};

// List of categories which are Curo Group's responsibility
var curo_categories = [
    'Allotment issue',
    'Dead animals',
    'Dog fouling',
    'Excessive or dangerous littering',
    'Litter bin damaged',
    'Litter bin full',
    'Needles',
    'Obstructive vegetation',
    'Play area safety issue',
    'Trees and woodland'
];

fixmystreet.assets.banes.curo_found = function(layer) {
    var category = fixmystreet.reporting.selectedCategory().category;
    if (curo_categories.indexOf(category) === -1 || banes_on_road) {
        fixmystreet.message_controller.road_found(layer);
        return;
    }
    fixmystreet.message_controller.road_not_found(layer);
};
fixmystreet.assets.banes.curo_not_found = function(layer) {
    fixmystreet.message_controller.road_found(layer);
};

fixmystreet.assets.banes.rightsofway_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fillColor: '#790d8a',
        strokeColor: "#790d8a",
        strokeWidth: 4,
        strokeOpacity: 0.8,
        fillOpacity: 0.8
    })
});

/* Bexley */

fixmystreet.assets.bexley = {};
fixmystreet.assets.bexley.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': fixmystreet.assets.style_default,
  'hover': fixmystreet.assets.style_default_hover,
  'select': fixmystreet.assets.construct_named_select_style("${Unit_No}")
});

/* Brent */

fixmystreet.assets.brent = {};

// The label for street light markers should be everything after the final
// '-' in the feature's unit_id attribute.
var brent_select_style = fixmystreet.assets.construct_named_select_style("${unit_id}");
brent_select_style.createLiterals = function() {
    var literals = Object.getPrototypeOf(this).createLiterals.apply(this, arguments);
    if (literals.label && literals.label.split) {
        literals.label = literals.label.split("-").slice(-1)[0];
    }
    return literals;
};

fixmystreet.assets.brent.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': fixmystreet.assets.style_default,
  'hover': fixmystreet.assets.style_default_hover,
  'select': brent_select_style
});

fixmystreet.assets.brent.construct_asset_name = function(id) {
    if (id.split) {
        var code = id.split("-").slice(-1)[0];
        return {id: code, name: 'street light'};
    }
};

fixmystreet.assets.brent.found = function(layer) {
    fixmystreet.message_controller.road_found(layer);
};

fixmystreet.assets.brent.not_found = function(layer) {
    fixmystreet.message_controller.road_not_found(layer, function() {return true;});
};

fixmystreet.assets.brent.road_found = function(layer) {
    fixmystreet.message_controller.road_found(layer);
};

fixmystreet.assets.brent.road_not_found = function(layer) {
    if (brent_on_red_route()) {
        fixmystreet.message_controller.road_found(layer);
    } else {
        fixmystreet.message_controller.road_not_found(layer);
    }
};

function brent_on_red_route() {
    var red_routes = fixmystreet.map.getLayersByName("Red Routes");
    if (!red_routes.length) {
        return false;
    }
    red_routes = red_routes[0];
    return !!red_routes.selected_feature;
}

fixmystreet.assets.brent.cemetery_actions = {
    found: function(layer) {
        var currentCategory = fixmystreet.reporting.selectedCategory().category;
        if (!fixmystreet.reporting_data || currentCategory === '') {
            // Skip checks until category has been selected.
            fixmystreet.message_controller.road_found(layer);
            return;
        }
        var category = fixmystreet.reporting_data.by_category[currentCategory];

        // If this category is non-TfL then disable reporting.
        if (category.bodies.indexOf('TfL') === -1) {
            // Need to pass a criterion function to force the not found message to be shown.
            fixmystreet.message_controller.road_not_found(layer, function() { return true; });
        } else {
            fixmystreet.message_controller.road_found(layer);
        }
    },
    not_found: function(layer) {
        fixmystreet.message_controller.road_found(layer);
    }
};

/* Bristol */

fixmystreet.assets.bristol = {};
fixmystreet.assets.bristol.park_stylemap = new OpenLayers.StyleMap({
    default: new OpenLayers.Style({
        fill: true,
        fillColor: "#1be547",
        fillOpacity: "0.25"
    })
});

fixmystreet.assets.bristol.road_property_found = function(layer) {
    var roads = fixmystreet.map.getLayersByName('bristol_roads')[0];
    fixmystreet.message_controller.road_found(roads);
};

fixmystreet.assets.bristol.road_property_not_found = function(layer) {
    var roads = fixmystreet.map.getLayersByName('bristol_roads')[0];
    var property = fixmystreet.map.getLayersByName('bristol_property')[0];
    if (!roads.selected_feature && !property.selected_feature && !fixmystreet.staff_set_up) {
        fixmystreet.message_controller.road_not_found(roads, function() {return true;});
    }
};

fixmystreet.assets.bristol.gullies_construct_selected_asset_message = function(asset) {
    if (!asset.attributes.TAGS) {
        return '';
    }
    return '<div class="box-warning"><strong>This gully will be cleansed as part of our annual programme. Once this has been scheduled we’ll change this report to closed.</strong></div>';
};

/* Bromley */

fixmystreet.assets.bromley = {};
fixmystreet.assets.bromley.parks_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fillColor: "#C3D9A2",
        fillOpacity: 0.6,
        strokeWidth: 2,
        strokeColor: '#90A66F'
    })
});
fixmystreet.assets.bromley.prow_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fill: false,
        fillOpacity: 0,
        strokeColor: "#660099",
        strokeOpacity: 0.5,
        strokeWidth: 6
    })
});

fixmystreet.assets.bromley.found = function(layer) {
    fixmystreet.message_controller.road_not_found(layer, function() {return true;});
};

fixmystreet.assets.bromley.not_found = function(layer) {
    fixmystreet.message_controller.road_found(layer);
};

fixmystreet.assets.bromley.set_asset_owner = function() {
    $('#form_fms_layer_owner').val('bromley');
};

fixmystreet.assets.bromley.unset_asset_owner = function() {
    $('#form_fms_layer_owner').val('');
};

fixmystreet.assets.bromley.remove_park_message = function(layer) {
    delete layer.map_messaging.asset;
};

fixmystreet.assets.bromley.add_park_message = function(layer) {
    layer.fixmystreet.asset_message_immediate = true;
    layer.map_messaging.asset = layer.fixmystreet.no_asset_message;
};

fixmystreet.assets.bromley.chinbrook_found = function(layer) {
    fixmystreet.message_controller.road_not_found(layer, function() {return true;});
};

fixmystreet.assets.bromley.chinbrook_not_found = function(layer) {
    fixmystreet.message_controller.road_found(layer);
};

/* Buckinghamshire */

fixmystreet.assets.buckinghamshire = {};

// Since the move to Alloy street light features are suffixed with road name
// in the title attribute. We don't want to display this so we strip it.
// Title is of the form "XX111,STREET NAME" e.g. "LC004,MARKET SQUARE" -
// we only want the "LC004" bit.
OpenLayers.Layer.BuckinghamshireLights = OpenLayers.Class(OpenLayers.Layer.VectorAssetMove, {
    preFeatureInsert: function(feature) {
        if (feature.attributes.title && feature.attributes.title.split) {
            feature.attributes.title = feature.attributes.title.split(",")[0];
        }
    },
    CLASS_NAME: 'OpenLayers.Layer.BuckinghamshireLights'
});

fixmystreet.assets.buckinghamshire.prow_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        strokeColor: "#790d8a",
        strokeOpacity: 0.8,
        strokeWidth: 4
    })
});

fixmystreet.assets.buckinghamshire.prow_selected = function(asset) {
    var type = asset.attributes.InfraTypeGroupDescr;
    if (type === 'Other') {
        type = asset.attributes.InfraTypeDescr.replace('Other/', '');
        if (type === 'Undefined') {
            type = '';
        }
    }
    var id = asset.attributes.InfraCode;
    return 'You have selected ' + type + ' <b>' + id + '</b>';
};

// Found PROW road
fixmystreet.assets.buckinghamshire.prow_road_found = function(layer, feature) {
    fixmystreet.message_controller.road_found(layer, feature);
    if ( fixmystreet.assets.selectedFeature() ) {
        // Hide non-stopper message if spot selected
        delete layer.map_messaging.asset;
        return;
    }
    fixmystreet.assets.named_select_action_found.call(layer, feature);
};

fixmystreet.assets.buckinghamshire.prow_road_selected = function(asset) {
    return 'You have selected Right of Way <b>' + asset.attributes.RouteCode + '</b>';
};

// PROW road not found
fixmystreet.assets.buckinghamshire.prow_road_not_found = function(layer) {
    fixmystreet.message_controller.road_not_found(layer);
    if ( fixmystreet.assets.selectedFeature() ) {
        // This may never be reached, as selecting a spot PROW asset implies
        // a road has also been found
        return;
    }

    fixmystreet.assets.named_select_action_not_found.call(layer);
};

fixmystreet.assets.buckinghamshire.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': fixmystreet.assets.style_default,
  'hover': fixmystreet.assets.style_default_hover,
  'select': fixmystreet.assets.construct_named_select_style("${title}")
});

// The "whole street asset" layer indicates who is responsible for maintaining
// a road via the 'feature_ty' attribute on features.
// These are roads that Bucks maintain.
var bucks_types = [
    "2", // HW: STRATEGIC ROUTE
    "3A", // HW: MAIN DISTRIBUTOR
    "3B", // HW: SECONDARY DISTRIBUTOR
    "4A", // HW: LINK ROAD
    "4B", // HW: LOCAL ACCESS ROAD
    "9", // HW: NO CARRIAGEWAY
    "98", // HW: METALLED PUBLIC FOOTPATH
    "99"  // HW: METALLED PUBLIC BRIDLEWAY
];
// And these are roads they don't maintain.
var non_bucks_types = [
    "HE", // HW: HIGHWAYS ENGLAND
    "HWOA", // OTHER AUTHORITY
    "HWSA", // HW: Whole Street Asset
    "P", // HW: PRIVATE
];

// We show roads that Bucks are and aren't responsible for, and display a
// message to the user if they click something Bucks don't maintain.
fixmystreet.assets.buckinghamshire.types_to_show = bucks_types.concat(non_bucks_types);

// Some road types we don't want to display at all.
var bucks_types_to_hide = [
    "11", // HW: BYWAY OPEN TO TRAFFIC
    "12", // HW: FOOTPATH PROW
    "13", // HW: BYWAY RESTRICTED
    "14", // HW: BRIDLEWAY
    "9", // HW: NO CARRIAGEWAY
];

var bucks_highways_style = new OpenLayers.Style({
    fill: false,
    strokeColor: "#5555FF",
    strokeOpacity: 0.1,
    strokeWidth: 7
});

function bucks_owns_feature(f) {
    return f &&
           f.attributes &&
           f.attributes.feature_ty &&
           OpenLayers.Util.indexOf(bucks_types, f.attributes.feature_ty) > -1;
}

function bucks_does_not_own_feature(f) {
    return !bucks_owns_feature(f);
}

var bucks_rule_owned = create_rule(bucks_owns_feature);
var bucks_rule_not_owned = create_rule(bucks_does_not_own_feature, { strokeColor: "#555555" });
bucks_highways_style.addRules([bucks_rule_owned, bucks_rule_not_owned]);

fixmystreet.assets.buckinghamshire.street_stylemap = new OpenLayers.StyleMap({
    'default': bucks_highways_style
});

$(fixmystreet).on('report_new:highways_change', function() {
    if (fixmystreet.body_overrides.get_only_send() === 'National Highways') {
        $('#bucks_dangerous_msg').hide();
    } else {
        $('#bucks_dangerous_msg').show();
    }
});

var bucks_streetlight_code_to_type = {
  'LC': 'street light',
  'S': 'sign',
  'BB': 'belisha beacon',
  'B': 'bollard',
  'BS': 'traffic signal',
  'VMS': 'sign',
  'RB': 'bollard',
  'CPS': 'sign',
  'SF': 'sign'
};

fixmystreet.assets.buckinghamshire.labeled_construct_asset_name = function(id) {
    var code = id.replace(/[O0-9]+[A-Z]*/g, '');
    return {id: id, name: bucks_streetlight_code_to_type[code] || 'street light'};
};

fixmystreet.assets.buckinghamshire.streetlight_construct_selected_asset_message = function(asset) {
    var id = asset.attributes[this.fixmystreet.feature_code] || '';
    if (id === '') {
        return;
    }
    var data = this.fixmystreet.construct_asset_name(id);
    var extra = '. Only ITEMs maintained by Buckinghamshire Highways are displayed.';
    extra = extra.replace(/ITEM/g, data.name);
    return 'You have selected ' + data.name + ' <b>' + data.id + '</b>' + extra;
};
fixmystreet.assets.buckinghamshire.streetlight_asset_found = function(asset) {
    fixmystreet.message_controller.asset_found.call(this, asset);
    fixmystreet.assets.named_select_action_found.call(this, asset);
};
fixmystreet.assets.buckinghamshire.streetlight_asset_not_found = function() {
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

// When the auto-asset selection of a layer occurs, the data for inspections
// may not have loaded. So make sure we poke for a check when the data comes
// in.
function bucks_inspection_layer_loadend() {
    var type = 'junctions';
    var layer = fixmystreet.assets.layers.filter(function(elem) {
        return test_layer_typename(elem.fixmystreet, "Buckinghamshire Council", type);
    });
    layer[0].checkSelected();
}

if (fixmystreet.cobrand == 'buckinghamshire' || fixmystreet.cobrand == 'fixmystreet') {
    $(function(){
        var layer = fixmystreet.map.getLayersByName('Bucks Junction Inspections')[0];
        if (layer) {
            layer.events.register( 'loadend', layer, bucks_inspection_layer_loadend);
        }
    });
}

fixmystreet.assets.buckinghamshire.drains_construct_selected_asset_message = function(asset) {
    if (!asset.attributes.next_cleaned_date) {
        return '';
    }
    return 'This gulley will next be cleaned: ' + asset.attributes.next_cleaned_date;
};

fixmystreet.assets.buckinghamshire.verge_found = function(layer, feature) {
    fixmystreet.assets.named_select_action_found.call(layer, feature);
};
fixmystreet.assets.buckinghamshire.verge_not_found = function(layer) {
    fixmystreet.assets.named_select_action_not_found.call(layer);
};
fixmystreet.assets.buckinghamshire.verge_construct_selected_asset_message = function(asset) {
    if (!asset.attributes.start_time) {
        return '';
    }
    var regExDate = /([0-9]{4})-([0-9]{2})-([0-9]{2})/;
    var myMatch = regExDate.exec(asset.attributes.start_time);
    if (!myMatch) {
        return '';
    }
    var months = [ "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December" ];
    var month = months[myMatch[2]-1];
    return 'This grass is due to be cut in ' + month + ' ' + myMatch[1];
};

fixmystreet.assets.buckinghamshire.street_found = function(layer, feature) {
    var map = {
        "HE": '#js-not-council-road-he',
        "HWOA": '#js-not-council-road-other'
    };
    var msg_id = map[feature.attributes.feature_ty] || '#js-not-council-road';
    fixmystreet.message_controller.road_found(layer, feature, function(feature) {
        if (OpenLayers.Util.indexOf(bucks_types, feature.attributes.feature_ty) != -1) {
            return true;
        }
        return false;
    }, msg_id);
};
fixmystreet.assets.buckinghamshire.street_not_found = function(layer) {
    fixmystreet.message_controller.road_not_found(layer, function() {
        var selected = fixmystreet.reporting.selectedCategory();
        if (selected.group == 'Grass, hedges and weeds') {
            // Want to always show the road not found message.
            // This skips the is_only_body check in road_not_found
            return true;
        }
        return false;
    });
};

fixmystreet.assets.buckinghamshire.winter_found = function() {
    var $div = $(".js-reporting-page.js-gritting-notice");
    if ($div.length) {
        $div.removeClass('js-reporting-page--skip');
    } else {
        var msg = "<div class='box-warning js-gritting-notice'>" +
                    "<h1>Winter Gritting</h1>" +
                    "<p>The road you have selected is on a regular " +
                    "gritting route, and will be gritted according " +
                    "to the published " +
                    "<a href='https://www.buckinghamshire.gov.uk/parking-roads-and-transport/check-to-see-which-roads-are-gritted/'>" +
                    "policy</a>.</p>" +
                    "</div>";
        $div = $(msg);
        fixmystreet.pageController.addNextPage('gritting', $div);
    }
};
fixmystreet.assets.buckinghamshire.winter_not_found = function() {
    $('.js-reporting-page.js-gritting-notice').addClass('js-reporting-page--skip');
};

fixmystreet.assets.buckinghamshire.car_parks_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fillColor: "#BBB",
        fillOpacity: 0.5,
        strokeWidth: 2,
        strokeColor: '#666666'
    })
});

// The maximum speed for reports to be sent to the parish council.
var bucks_parish_speed_threshold = 30;

fixmystreet.assets.buckinghamshire.speed_found = function(layer, feature, criterion, msg_id) {
    // Answer speed limit question based on speed limit of the road.
    var $question = $('#form_speed_limit_greater_than_30');
    if (feature.attributes.speed && feature.attributes.speed <= bucks_parish_speed_threshold) {
        $question.val('no');
    } else {
        $question.val('yes');
    }
    // Fire the change event so the council text is updated.
    $question.trigger('change');
};
fixmystreet.assets.buckinghamshire.speed_not_found = function(layer) {
    $('#form_speed_limit_greater_than_30').val('dont_know').trigger('change');
};

/* Camden */

fixmystreet.assets.camden = {};
fixmystreet.assets.camden.housing_estate_actions = {
    // When a housing estate is found we want to prevent reporting,
    // which is why we run the road_not_found function, to display
    // the message.
    found: function(layer) {
        var currentCategory = fixmystreet.reporting.selectedCategory().category;
        if (!fixmystreet.reporting_data || currentCategory === '') {
            // Skip checks until category has been selected.
            fixmystreet.message_controller.road_found(layer);
            return;
        }
        var category = fixmystreet.reporting_data.by_category[currentCategory];

        // If this category is non-TfL then disable reporting.
        if (category.bodies.indexOf('TfL') === -1) {
            // Need to pass a criterion function to force the not found message to be shown.
            fixmystreet.message_controller.road_not_found(layer, function() { return true; });
        } else {
            fixmystreet.message_controller.road_found(layer);
        }
    },
    not_found: function(layer) {
        fixmystreet.message_controller.road_found(layer);
    }
};

// Filter to check for symlink != 0
fixmystreet.assets.camden.filter_column = new OpenLayers.Filter.Comparison({
    type: OpenLayers.Filter.Comparison.NOT_EQUAL_TO,
    property: "symlink",
    value: "0"
});

/* Canal & River Trust */

fixmystreet.assets.canalrivertrust = {};

function crt_owns_feature(f) {
    return f && f.attributes && f.attributes.is_trust_owned == 1;
}

function crt_does_not_own_feature(f) {
    return !crt_owns_feature(f);
}

// Assets the Trust doesn't own are shown in grey, and can be
// selected but block reporting (see asset_found below)
var crt_owned_default_style = new OpenLayers.Style({
    fillColor: "#868686",
    fillOpacity: 0.6,
    strokeColor: "#000000",
    strokeOpacity: 0.6,
    strokeWidth: 2,
    pointRadius: 4,
    title: 'Not maintained by the Canal & River Trust'
});
crt_owned_default_style.addRules([
    create_rule(crt_owns_feature, {
        fillColor: "#FFFF00",
        pointRadius: 6,
        title: ''
    }),
    create_rule(crt_does_not_own_feature)
]);

fixmystreet.assets.canalrivertrust.owned_stylemap = new OpenLayers.StyleMap({
    'default': crt_owned_default_style,
    'select': fixmystreet.assets.style_default_select,
    'hover': fixmystreet.assets.style_default_hover
});

fixmystreet.assets.canalrivertrust.asset_found = function(asset) {
    fixmystreet.message_controller.asset_found.call(this, asset, crt_owns_feature, '#js-not-trust-owned');
    if (crt_owns_feature(asset)) {
        fixmystreet.assets.named_select_action_found.call(this, asset);
    } else {
        fixmystreet.assets.named_select_action_not_found.call(this);
    }
};
fixmystreet.assets.canalrivertrust.asset_not_found = function() {
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

// Tunnels (treated as 'road' assets) and tunnel portals (spot assets).
// Follow similar pattern to Bucks PROWs and spot assets on those PROWs.

// Unowned tunnels are dark and wide enough to stand out from the canal line
var crt_tunnel_default_style = new OpenLayers.Style({
    strokeColor: "#333333",
    strokeOpacity: 0.9,
    strokeWidth: 6,
    title: 'Not maintained by the Canal & River Trust'
});
crt_tunnel_default_style.addRules([
    create_rule(crt_owns_feature, {
        strokeColor: "#790d8a",
        strokeOpacity: 0.8,
        strokeWidth: 4,
        title: ''
    }),
    create_rule(crt_does_not_own_feature)
]);

fixmystreet.assets.canalrivertrust.tunnel_stylemap = new OpenLayers.StyleMap({
    'default': crt_tunnel_default_style
});

fixmystreet.assets.canalrivertrust.tunnel_found = function(layer, feature) {
    // A selected portal takes precedence over the nearest tunnel
    if (!crt_owns_feature(feature) && !fixmystreet.assets.selectedFeature()) {
        fixmystreet.assets.canalrivertrust.tunnel_not_found(layer, '#js-not-trust-owned');
        return;
    }
    fixmystreet.message_controller.road_found(layer, feature);
    if ( fixmystreet.assets.selectedFeature() ) {
        // Hide non-stopper message if spot selected
        delete layer.map_messaging.asset;
        return;
    }
    fixmystreet.assets.named_select_action_found.call(layer, feature);
};

fixmystreet.assets.canalrivertrust.tunnel_not_found = function(layer, msg_id) {
    fixmystreet.message_controller.tunnel_not_found(layer, msg_id);

    // Force deletion of 'You have selected tunnel...' message as it does
    // not otherwise happen if e.g. another category selected
    delete layer.map_messaging.asset;
};

// Selecting a portal the Trust doesn't own shows a message on this layer
// (see asset_found), so clear it on deselect. Picking a portal is optional
// (the tunnel layer shows the "please select" message), so don't show
// one here, as asset_not_found would.
fixmystreet.assets.canalrivertrust.portal_not_found = function() {
    fixmystreet.message_controller.asset_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

/* Central Bedfordshire */

fixmystreet.assets.centralbedfordshire = {};
fixmystreet.assets.centralbedfordshire.streetlight_stylemap = new OpenLayers.StyleMap({
    'default': fixmystreet.assets.style_default,
    'hover': fixmystreet.assets.style_default_hover,
    'select': fixmystreet.assets.construct_named_select_style("${label}")
});

fixmystreet.assets.centralbedfordshire.style_default_green = new OpenLayers.Style({
    fillColor: "#55BB00",
    fillOpacity: 0.6,
    strokeColor: "#000000",
    strokeOpacity: 0.8,
    strokeWidth: 2,
    pointRadius: 6
});

fixmystreet.assets.centralbedfordshire.tree_stylemap = new OpenLayers.StyleMap({
    'default': fixmystreet.assets.centralbedfordshire.style_default_green,
    'hover': fixmystreet.assets.style_default_hover,
    'select': fixmystreet.assets.style_default_select
});

var centralbeds_types = [
    "CBC",
    "Fw",
];

function cb_should_not_require_road() {
    // Ensure the user can select anywhere on the map if they want to
    // make a report in certain groups/categories that are not road-specific.
    // This means we don't show the "not found" message if no category/group has yet been selected
    // or if one of these groups/categories has been selected.
    var selected = fixmystreet.reporting.selectedCategory();
    var groups = ["Housing", "Trees", "Flytipping and Bins", "Graffiti", "Salt bins", "Vegetation"];
    return groups.indexOf(selected.group) !== -1 ||
            selected.category === 'Public Rights of way' ||
            (!selected.group && !selected.category);
}

function cb_show_non_stopper_message(layer) {
    // For reports about trees on private roads, Central Beds want the
    // "not our road" message to be shown and also for the report to be
    // able to be made.
    // The existing stopper message code doesn't allow for this situation, so
    // this function is used to show a custom DOM element that contains the
    // message.
    var msg = $("#js-not-council-road").html();
    layer.map_messaging.asset = msg;
}

function cb_hide_non_stopper_message(layer) {
    delete layer.map_messaging.asset;
}

fixmystreet.assets.centralbedfordshire.found = function(layer, feature) {
    fixmystreet.message_controller.road_found(layer, feature, function(feature) {
        // Temporarily skip responsibility checks whilst we figure out
        // how to handle there being no 'adoption' attribute in new layer.
        return true;
        //cb_hide_non_stopper_message(layer);
        //if (OpenLayers.Util.indexOf(centralbeds_types, feature.attributes.adoption) != -1) {
            //return true;
        //}
        //if (cb_should_not_require_road()) {
            //cb_show_non_stopper_message(layer);
            //return true;
        //}
        //return false;
    }, "#js-not-council-road");
};
fixmystreet.assets.centralbedfordshire.not_found = function(layer) {
    //cb_hide_non_stopper_message(layer);
    if (cb_should_not_require_road()) {
        fixmystreet.message_controller.road_found(layer);
    } else {
        fixmystreet.message_controller.road_not_found(layer);
    }
};

/* Cheshire East */

fixmystreet.assets.cheshireeast = {};
fixmystreet.assets.cheshireeast.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': fixmystreet.assets.style_default,
  'hover': fixmystreet.assets.style_default_hover,
  'select': fixmystreet.assets.construct_named_select_style("${asset_id}")
});

/* East Sussex */

OpenLayers.Format.EastSussex = OpenLayers.Class(OpenLayers.Format.JSON, {
    read: function(json, type, filter) {
        var obj = json;
        if (typeof json == "string") {
            obj = OpenLayers.Format.JSON.prototype.read.apply(this,
                                                              [json, filter]);
        }

        var results = [];
        for (var i=0, len=obj.length; i<len; i++) {
            var item = obj[i];
            var geom = new OpenLayers.Geometry.Point(item.Mid_Location__c.longitude, item.Mid_Location__c.latitude);
            var vec = new OpenLayers.Feature.Vector(geom, item);
            results.push(vec);
        }

        return results;
    },
    CLASS_NAME: "OpenLayers.Format.EastSussex"
});

OpenLayers.Protocol.EastSussex = OpenLayers.Class(OpenLayers.Protocol.HTTP, {
    read: function(options) {
        OpenLayers.Protocol.prototype.read.apply(this, arguments);
        options = options || {};
        options.params = OpenLayers.Util.applyDefaults(
            options.params, this.options.params);
        options = OpenLayers.Util.applyDefaults(options, this.options);
        var types = options.types.join('&types=');
        var coords = fixmystreet.map.getCenterWGS84();
        options.url = options.url + '?longitude=' + coords.lat + '&latitude=' + coords.lon + '&types=' + types;
        var resp = new OpenLayers.Protocol.Response({requestType: "read"});
        resp.priv = OpenLayers.Request.GET({
            url: options.url,
            callback: this.createCallback(this.handleRead, resp, options),
            params: options.params,
            headers: options.headers
        });
    },
    CLASS_NAME: "OpenLayers.Protocol.EastSussex"
});

// can have multiple group
if (fixmystreet.cobrand == 'fixmystreet') {
    $(function(){
        $("#problem_form").on("change.category", function() {
            var group = '';
            if (OpenLayers.Util.indexOf(fixmystreet.bodies, 'East Sussex County Council') != -1 ) {
              group = fixmystreet.reporting.selectedCategory().group;
            }
            $('#form_group').val(group);
        });
    });
}

fixmystreet.assets.eastsussex = {};
fixmystreet.assets.eastsussex.construct_selected_asset_message = function(asset) {
    var last_clean = asset.attributes.Gully_Last_Clean_Date__c || '';
    var next_clean = asset.attributes.Gully_Next_Clean_Date__c || '';
    if (last_clean !== '' || next_clean !== '') {
        var message = '';
        if (last_clean) { message += '<b>Last Cleaned</b>: ' + last_clean; }
        if (next_clean) { message += ' <b>Next Clean</b>: ' + next_clean; }
        return message;
    }
};

/* Gloucester */

fixmystreet.assets.gloucester = {};

fixmystreet.assets.gloucester.watercourses_filter = function(feature) {
    var maintenanceDuty = feature.attributes.Maintenance_Duty;
    return maintenanceDuty && maintenanceDuty.startsWith('GCiC');
};

fixmystreet.assets.gloucester.street_or_plot_found = function(layer, asset) {
    if (asset.attributes.owner && asset.attributes.owner[0] === '64a8227cebabca0376c5c0dd') {
        var combined = layer.fixmystreet.combined;
        var key_layer = fixmystreet.map.getLayersByName(combined[0])[0];
        var original_no_asset_message = key_layer.fixmystreet.no_asset_message;
        var no_asset_message = "This land is <strong>not owned or managed by Gloucester City Council</strong>. You may wish to contact the relevant landowner or organisation responsible for this site. Ownership details can be obtained through <a href=\"https://www.gov.uk/land-registry\">HM Land Registry</a>.";

        key_layer.fixmystreet.no_asset_message = no_asset_message;
        fixmystreet.message_controller.road_not_found(key_layer, function() { return true; } );
        key_layer.fixmystreet.no_asset_message = original_no_asset_message;
    } else {
        var selected_usrn = layer.selected_feature.attributes.itemId;
        $('input[name="asset_resource_id"]').val(selected_usrn);
        fixmystreet.assets.cobranduk.combined_road_found(layer, asset);
    }
};

fixmystreet.assets.gloucester.street_or_plot_not_found = function(layer) {
    var outcome = fixmystreet.assets.cobranduk.combined_road_not_found(layer);
    if (outcome === 'no') {
        $('input[name="asset_resource_id"]').val('');
    }
};

fixmystreet.assets.cobranduk = {};

/* Gloucester have separate layers for watercourses and ponds which
 * they want to act as a single layer, with selection required.
 * This is similar to other combined layers so this is a generic
 * function requiring the two layer to be combined to have names
 * which are then specified in an array in layer.fixmystreet.combined
 *
 * 1. Don't block when a selection is made in one but not the other.
 * 2. Do block when there isn't a selection in either.
 * 3. Only apply the block to one layer so we don't show the block message twice. */

fixmystreet.assets.cobranduk.combined_road_found = function(layer, asset) {
    var combined = layer.fixmystreet.combined;
    var name = layer.fixmystreet.name;
    if (!combined || !name) {
        console.warn("Layers not set up correctly");
        return;
    } else {
        var key_layer = fixmystreet.map.getLayersByName(combined[0])[0];
        fixmystreet.message_controller.road_found(key_layer);
    }
};

fixmystreet.assets.cobranduk.combined_road_not_found = function(layer) {
    var combined = layer.fixmystreet.combined;
    var name = layer.fixmystreet.name;
    if (!combined || !name) {
        console.warn("Layers not set up correctly");
        return 'error';
    } else {
        var key_layer = fixmystreet.map.getLayersByName(combined[0])[0];
        var secondary_layer = fixmystreet.map.getLayersByName(combined[1])[0];
        if (!key_layer.selected_feature && !secondary_layer.selected_feature) {
            fixmystreet.message_controller.road_not_found(key_layer, function() { return true; });
            return 'no';
        }
        return 'yes';
    }
};

/* Gloucester have separate layers for free and paid car parks which
 * they want to act as a single layer, with selection required.
 * The car_park_found and car_park_not_found functions fire separately for each
 * sub layer so we need to make sure that we:
 * 1. Don't block when a selection is made in one but not the other.
 * 2. Do block when there isn't a selection in either.
 * 3. Only apply the block to one layer so we don't show the block message twice. */

fixmystreet.assets.gloucester.car_park_found = function(layer, asset) {
    var free_car_parks_layer = fixmystreet.map.getLayersByName('free_car_parks')[0];
    fixmystreet.message_controller.road_found(free_car_parks_layer);
};

fixmystreet.assets.gloucester.car_park_not_found = function(layer) {
    var free_car_parks_layer = fixmystreet.map.getLayersByName('free_car_parks')[0];
    var paid_car_parks_layer = fixmystreet.map.getLayersByName('paid_car_parks')[0];
    if (!free_car_parks_layer.selected_feature && !paid_car_parks_layer.selected_feature) {
        fixmystreet.message_controller.road_not_found(free_car_parks_layer, function() { return true; });
    }
};

/* Similar to car parks, Gloucester make use of separate layers for public land
 * and public highways which they want to act as a single public layer with
 * reports in most categories needing to be made within or nearby assets in these.
 * The public_found and public_not_found functions fire separately for each
 * sub layer so we need to make sure that we:
 * 1. Don't block when a selection is made in one but not the other.
 * 2. Do block when there isn't a selection in either.
 * 3. Only apply the block to one layer so we don't show the block message twice. */

fixmystreet.assets.gloucester.public_relevant = function(options) {
    return (options.group || options.category) &&
        options.group != 'Car parks' &&
        options.group != 'Graffiti' &&
        options.group != 'Litter bins' &&
        options.group != 'Playground and park equipment' &&
        options.group != 'Public toilets' &&
        options.group != 'Watercourse' &&
        options.category != 'Dog fouling';
};

fixmystreet.assets.gloucester.public_found = function(layer, asset) {
    var public_land = fixmystreet.map.getLayersByName('public_land')[0];
    fixmystreet.message_controller.road_found(public_land);
};

fixmystreet.assets.gloucester.public_not_found = function(layer) {
    var public_land = fixmystreet.map.getLayersByName('public_land')[0];
    var public_highways = fixmystreet.map.getLayersByName('public_highways')[0];
    if (!public_land.selected_feature && !public_highways.selected_feature) {
        fixmystreet.message_controller.road_not_found(public_land, function() { return true; });
    }
};

/* Gloucestershire */

fixmystreet.assets.gloucestershire = {};

fixmystreet.assets.gloucestershire.street_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fill: false,
        strokeColor: "navy",
        strokeOpacity: 0.5,
        strokeWidth: 8
    })
});

fixmystreet.assets.gloucestershire.traffic_asset_details = function() {
    var a = this.attributes;
    return "Install No: " + a.install_no + "\n" +
        "Equipment type: " + a.equip_type + "\n" +
        "LED/Halogen: " + a.led_halogen;
};

// attendedDate is a Unix timestamp in milliseconds;
// -2209161600000 is 1899-12-30, used to mean "no date"
fixmystreet.assets.gloucestershire.drains_construct_selected_asset_message = function(asset) {
    var date = asset.attributes.attendedDate;
    var message = '<p>All GCC gullies are maintained on a cyclical program. ' +
        'For more information, please visit the ' +
        '<a href="https://www.gloucestershire.gov.uk/roads/road-maintenance/gully-emptying-schedules/">' +
        'Highways Road Maintenance/ Gully page</a>.</p>';
    if (!date || date === -2209161600000) {
        return message;
    }
    return message + '<p>This drain was last attended on ' +
        new Date(date).toLocaleDateString('en-GB') + '</p>';
};

/* Hackney */

fixmystreet.assets.hackney = {};
fixmystreet.assets.hackney.found = function(layer) {
    fixmystreet.message_controller.road_not_found(layer, function() {return true;});
};

fixmystreet.assets.hackney.canal_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fillColor: "#6CF",
        fillOpacity: 0.3,
        strokeColor: "#6CF",
        strokeOpacity: 1,
        strokeWidth: 2
    })
});

/* Hounslow */

fixmystreet.assets.hounslow = {};

// The label for street light markers should be everything after the final
// '/' in the feature's FeatureId attribute.
// This seems to be the easiest way to perform custom processing
// on style attributes in OpenLayers...
var hounslow_select_style = fixmystreet.assets.construct_named_select_style("${FeatureId}");
hounslow_select_style.createLiterals = function() {
    var literals = Object.getPrototypeOf(this).createLiterals.apply(this, arguments);
    if (literals.label && literals.label.split) {
        literals.label = literals.label.split("/").slice(-1)[0];
    }
    return literals;
};

fixmystreet.assets.hounslow.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': fixmystreet.assets.style_default,
  'hover': fixmystreet.assets.style_default_hover,
  'select': hounslow_select_style
});

fixmystreet.assets.hounslow.construct_asset_name = function(id) {
    if (id.split) {
        var code = id.split("/").slice(-1)[0];
        return {id: code, name: 'column'};
    }
};

/* Isle of Wight */

fixmystreet.assets.isleofwight = {};
fixmystreet.assets.isleofwight.streets_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fill: false,
        strokeColor: "#5555FF",
        strokeOpacity: 0.1,
        strokeWidth: 7
    })
});

fixmystreet.assets.isleofwight.not_found_msg_update = function() {
    $("input[name=asset_details]").val('');
    fixmystreet.assets.named_select_action_not_found.call(this);
};

fixmystreet.assets.isleofwight.found_item = function(asset) {
    fixmystreet.assets.named_select_action_found.call(this, asset);
};

fixmystreet.assets.isleofwight.construct_message = function(asset) {
    var id = asset.attributes.central_asset_id || '';
    if (id !== '') {
        var attrib = asset.attributes;
        var asset_name = attrib.feature_type_name + '; ' + attrib.site_name + '; ' + attrib.feature_location;
        $("input[name=asset_details]").val(asset_name);
        return 'You have selected ' + asset_name;
    }
};

fixmystreet.assets.isleofwight.line_found_item = function(layer, feature) {
    if ( fixmystreet.assets.selectedFeature() ) {
        return;
    }
    fixmystreet.assets.isleofwight.found_item.call(layer, feature);
};
fixmystreet.assets.isleofwight.line_not_found_msg_update = function(layer) {
    if ( fixmystreet.assets.selectedFeature() ) {
        return;
    }
    fixmystreet.assets.isleofwight.not_found_msg_update.call(layer);
};

/* Lincolnshire */

fixmystreet.assets.lincolnshire = {};
fixmystreet.assets.lincolnshire.barrier_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        strokeColor: "#000000",
        strokeOpacity: 0.9,
        strokeWidth: 4
    }),
    'select': new OpenLayers.Style({
        strokeColor: "#55BB00",
        strokeOpacity: 1,
        strokeWidth: 8
    }),
    'hover': new OpenLayers.Style({
        strokeWidth: 6,
        strokeOpacity: 1,
        strokeColor: "#FFFF00",
        cursor: 'pointer'
    })
});
fixmystreet.assets.lincolnshire.llpg_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fillOpacity: 0,
        strokeColor: "#000000",
        strokeOpacity: 0.25,
        strokeWidth: 2,
        pointRadius: 10,

        label: "${label}",
        labelOutlineColor: "white",
        labelOutlineWidth: 2,
        fontSize: '11px',
        fontWeight: 'bold'
    })
});

$(fixmystreet).on("report_new:page_change", function(e, $curr, $page) {
    if ($page.hasClass('js-lincs-grass-notice')) {
        $page.find('.js-reporting-page--next').prop('disabled', false);
    }
});

fixmystreet.assets.lincolnshire.grass_found = function(layer) {
    var data = layer.selected_feature.attributes;
    var parish_regex = new RegExp(/Contact Parish/);
    /* If it is handled by LCC and has cut dates provided,
    add an extra notice to the reporting form showing the cut dates */
    if (data.Cut_By.match(/LCC|F0|F1|Flail|STR/) && lincs_has_dates([data.Cut_1, data.Cut_2, data.Cut_3]).length) {
        var msg = "<h1>Grass cutting schedule</h1>" +
                    "<p>The grass in this area is scheduled to be cut ";
                    if (data.Cut_3 === 'N/A') {
                        msg = msg + "on <strong>" + lincs_has_dates([data.Cut_1, data.Cut_2, data.Cut_3])[0] + "</strong>";
                    } else {
                        msg = msg + "between <strong>" + lincs_has_dates([data.Cut_1, data.Cut_2, data.Cut_3])[0] + "</strong>";
                    }

        if (data.Cut_By != 'LCC') {
            msg += '<p>In rural areas we cut roads to the first 1.1m width from the edge of the road and leave the rest for wildlife except for areas providing visibility at junctions and bends where a greater width is cut. We also cut a strip either side of footways where possible.</p>';
        }
        msg += "<p>Does this answer your question about grass cutting?</p>";
        var $div = $(".js-reporting-page.js-lincs-grass-notice");
        if ($div.length) {
            $div.removeClass('js-reporting-page--skip');
            $div.find('.js-lincs-grass-dynamic').html(msg);
            $('.js-reporting-page--active').after($div);
        } else {
            msg = "<div class='box-warning js-lincs-grass-notice'><div class='js-lincs-grass-dynamic'>" + msg + '</div></div>';
            $div = $(msg);
            var $button = $("<div><button id='lincs-yes-verge-query' class='btn btn--block'>Yes</button></div>");
            $button.on( "click", function(e) {
                e.preventDefault();
                $('.js-reporting-page.js-lincs-grass-notice .js-reporting-page--next').prop('disabled', true);
                if (!$('#lincs-thank-you').length) {
                    $div.append('<p id="lincs-thank-you">Thank you for making an enquiry. If you have any other highways faults to report please <a href="/">make another report</a>.</p>');
                }
            });
            $div.append($button);
            fixmystreet.pageController.addNextPage('lincs_grass', $div);
            // We'll call the 'Continue' button 'No' for this page
            // as clicking 'No' should continue report
            $('.js-reporting-page.js-lincs-grass-notice .js-reporting-page--next').text('No');
        }
        fixmystreet.body_overrides.only_send('Lincolnshire County Council');
    }
    /* If handled by a district council (LCDC or SKDC) that says contact them,
    send the report to that relevant district council in their Grass Cutting category.
    If handled by LCC (or a district council) but with “Contact LCC” (or similar) as the cut date,
    do nothing and allow reporting to proceed to LCC’s Grass Cutting category.*/
    else if (data.Cut_By === 'DIS') {
        var district_council = {
            'LCDC': 'Lincoln City Council',
            'SKDC': 'South Kesteven District Council'
        };
        var lcc_regex = new RegExp(/Contact LCC/);
        if (district_council[data.Authority] && !lcc_regex.test(data.Cut_1)) {
            fixmystreet.body_overrides.only_send(district_council[data.Authority]);
        } else {
            fixmystreet.body_overrides.only_send('Lincolnshire County Council');
        }
    }
    /* If handled by a parish (with a cut date of “Contact Parish Council” or “Contact Parish to Add”)
    prevent reporting and display a message informing the user which parish council handles the area */
    else if (data.Cut_By === 'PAR' && parish_regex.test(data.Cut_1)) {
        var text = $('#js-lincs-parish-grass').html();
        new_text = text.replace('{{PARISH_COUNCIL}}', data.Authority);
        layer.fixmystreet.no_asset_message = new_text;
        fixmystreet.message_controller.road_found(layer, null, function() { return false; }, '#js-lincs-parish-grass');
    }

    function lincs_has_dates(cut_info) {
        var dates = [];
        if (cut_info[0].match(/Contact /) && cut_info[0] === cut_info[1] && cut_info[1] === cut_info[2]) {
            return dates;
        } else if (cut_info[0] && cut_info[1] && cut_info[2] === 'N/A') {
            var now = new Date();
            for (var i=0; i < cut_info.length; i++) {
                var date_components = cut_info[i].split(' ');
                var date = new Date(now.getFullYear(), months(date_components[1]), date_components[0], '23', '59', '59');
                if (date >= now) {
                    dates.push(cut_info[i]);
                    return dates;
                }
            }
            return dates;
        } else {
            for (var j=0; j < cut_info.length; j++) {
                var date_returned = check_date(cut_info[j]);
                if (date_returned) {
                    dates.push(date_returned);
                }
            }
            return dates;
        }

        function check_date(date) {
            var dates = date.split(" - ");
            if (dates.length === 2) {
                var now = new Date();
                var end_date_components = dates[1].split(' ');
                var end_date = new Date(now.getFullYear(), months(end_date_components[1]), end_date_components[0], '23', '59', '59');
                if (end_date < now) {
                    return 0;
                } else {
                    return date;
                }
            } else {
                return 0;
            }
        }
        function months($day) {
            var months = {
                January: '0',
                February: '1',
                March: '2',
                April: '3',
                May: '4',
                June: '5',
                July: '6',
                August: '7',
                September: '8',
                October: '9',
                November: '10',
                December: '11',
            };
            return months[$day];
        }
    }
};

fixmystreet.assets.lincolnshire.grass_not_found = function(layer) {
    $(".js-reporting-page.js-lincs-grass-notice").addClass('js-reporting-page--skip');
    // road_found to remove any stopper messages
    fixmystreet.message_controller.road_found(layer);
    fixmystreet.body_overrides.only_send('Lincolnshire County Council');
};

fixmystreet.assets.lincolnshire.light_found = function(asset) {
    fixmystreet.message_controller.asset_found.call(this);
    fixmystreet.body_overrides.only_send(asset.layer.fixmystreet.body);
};
fixmystreet.assets.lincolnshire.light_not_found = function() {
    fixmystreet.message_controller.asset_not_found.call(this);
    // Default to Lincolnshire if layer is visible
    // (this action fires on the Lincolnshire part of the asset layer)
    if (this.getVisibility()) {
        fixmystreet.body_overrides.only_send(this.fixmystreet.body);
    } else {
        fixmystreet.body_overrides.remove_only_send();
    }
};

fixmystreet.assets.lincolnshire.drains_construct_selected_asset_message = function(asset) {
    var freq = asset.attributes.Cleanse_Frequency.toLowerCase();
    var last = asset.attributes.Last_Inspection.substring(0, 10);
    if (last.substring(0, 4) == 'None') {
        return '';
    }
    var out = ['This drain was last cleaned on', last];
    if (freq != 'not assigned' && freq != 'not for cyclic cleanse') {
        if (/biennial/.test(freq)) {
            freq = 'biennial'; // Remove y1/y2
        }
        out.push('and is cleaned on');
        out.push(freq == 'annual' ? 'an' : 'a');
        out.push(freq, 'basis');
    }
    out = out.join(' ') + '.';
    return out;
};

/* Merton */

fixmystreet.assets.merton = {};
fixmystreet.assets.merton.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': fixmystreet.assets.style_default,
  'hover': fixmystreet.assets.style_default_hover,
  'select': fixmystreet.assets.construct_named_select_style("${UnitNumber}")
});

fixmystreet.assets.merton.streetlight_asset_found = function(asset) {
    fixmystreet.message_controller.asset_found.call(this, asset);
    fixmystreet.assets.named_select_action_found.call(this, asset);
};
fixmystreet.assets.merton.streetlight_asset_not_found = function() {
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

fixmystreet.assets.merton.light_selected_message = function(asset) {
    var id = asset.attributes[this.fixmystreet.feature_code] || '';
    var message = [
        'You have selected', this.fixmystreet.asset_item, '<b>' + id + '</b>.',
        'If needed, select a different street light. If the street light you want to report isn’t shown on the map, it means Merton Council does not maintain it. Please contact the appropriate landowner or service provider instead.'
    ];
    return message.join(' ');
};

fixmystreet.assets.merton.drain_selected_message = function(asset) {
    var id = asset.attributes[this.fixmystreet.feature_code] || '';
    var out = 'You have selected drain <b>' + id + '</b>. Choose a different drain if necessary. If the drain you wish to report does not show on the map then please report as an Unmapped Drain or Gully problem.';
    return out;
};

merton_style_default_green = new OpenLayers.Style({
    fillColor: "#55BB00",
    strokeColor: "#000000",
    strokeOpacity: 0.8,
    strokeWidth: 4,
    pointRadius: 12
});

fixmystreet.assets.merton.recyling_stylemap = new OpenLayers.StyleMap({
    'default': merton_style_default_green,
    'hover': fixmystreet.assets.style_default_hover,
    'select': fixmystreet.assets.style_default_select
});
fixmystreet.assets.merton.park_found = function(layer) {
    fixmystreet.body_overrides.only_send(layer.fixmystreet.body);

    var combined = layer.fixmystreet.combined;
    layer = fixmystreet.map.getLayersByName(combined[0])[0];
    var secondary_layer = fixmystreet.map.getLayersByName(combined[1])[0];

    var asset = secondary_layer.selected_feature || layer.selected_feature;
    var park_name = asset.attributes.ParkName;

    // Have to handle attribute setting behaviour here so that one layer
    // doesn't overwrite the data from the other usrn:
    $("input[name=ParkID]").val(asset.attributes.ParkID);
    $("input[name=ParkName]").val(park_name);
    $("input[name=AssetNumber]").val(asset.attributes.AssetNumber);

    if (park_name == 'Morden Hall Park') {
        layer.fixmystreet.no_asset_msg_id = '#js-not-a-park-morden-hall';
        fixmystreet.message_controller.road_not_found(layer, function() { return true; });
    } else if (park_name == 'Watermeads Nature Reserve') {
        layer.fixmystreet.no_asset_msg_id = '#js-not-a-park-watermeads';
        fixmystreet.message_controller.road_not_found(layer, function() { return true; });
    } else if (park_name === 'Mitcham Common Conservators') {
        layer.fixmystreet.no_asset_msg_id = '#js-not-a-park-mitcham-common';
        fixmystreet.message_controller.road_not_found(layer, function() { return true; });
    } else if (park_name === 'Wimbledon Common') {
        layer.fixmystreet.no_asset_msg_id = '#js-not-a-park-wimbledon-common';
        fixmystreet.message_controller.road_not_found(layer, function() { return true; });
    } else {
        layer.map_messaging.asset = 'You have selected <b>' + park_name + '</b>.';
        fixmystreet.message_controller.road_found(layer);
    }
};

fixmystreet.assets.merton.park_not_found = function(layer) {
    var outcome = fixmystreet.assets.cobranduk.combined_road_not_found(layer);
    if (outcome === 'no') {
        delete layer.map_messaging.asset;
        fixmystreet.body_overrides.remove_only_send();
        layer.fixmystreet.no_asset_msg_id = '#js-not-a-merton-park';
    }
};

fixmystreet.assets.merton.tree_asset_found = function(asset) {
    fixmystreet.message_controller.asset_found.call(this, asset);
    fixmystreet.assets.named_select_action_found.call(this, asset);
};

fixmystreet.assets.merton.tree_asset_not_found = function() {
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

// We have a single message construction function for both
// the groups and points layers because asset_found and asset_not_found
// fire for all visible layers when any feature is selected so,
// even if we had separate functions for each layer, both would fire
// and the last one would always win.
fixmystreet.assets.merton.tree_selected_message = function(asset) {
    var site_name = asset.attributes.SITENAME;
    if (!site_name) {
        return;
    }
    var descriptor = 'a tree';
    if (asset.layer.fixmystreet.wfs_feature == "tree_groups") {
        descriptor = 'trees';
    }
    return [
        'You have selected', descriptor, 'in', site_name + '.'
    ].join(' ');
};

fixmystreet.assets.merton.tree_asset_found = function(asset) {
    fixmystreet.message_controller.asset_found.call(this, asset);
    fixmystreet.assets.named_select_action_found.call(this, asset);
};

fixmystreet.assets.merton.tree_asset_not_found = function() {
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

// We have a single message construction function for both
// the groups and points layers because asset_found and asset_not_found
// fire for all visible layers when any feature is selected so,
// even if we had separate functions for each layer, both would fire
// and the last one would always win.
fixmystreet.assets.merton.tree_selected_message = function(asset) {
    var site_name = asset.attributes.SITENAME;
    if (!site_name) {
        return;
    }
    var descriptor = 'a tree';
    if (asset.layer.fixmystreet.wfs_feature == "tree_groups") {
        descriptor = 'trees';
    }
    return [
        'You have selected', descriptor, 'in', site_name + '.'
    ].join(' ');
};

/* Northamptonshire */

fixmystreet.assets.northamptonshire = {};

fixmystreet.assets.northamptonshire.asset_found = function(asset) {
    if (fixmystreet.message_controller.asset_found.call(this)) {
        return;
    }
    var lonlat = asset.geometry.getBounds().getCenterLonLat();
    // Features considered overlapping if within 1M of each other
    // TODO: Should zoom/marker size be considered when determining if markers overlap?
    var overlap_threshold = 1;
    var overlapping_features = this.getFeaturesWithinDistance(
        new OpenLayers.Geometry.Point(lonlat.lon, lonlat.lat),
        overlap_threshold
    );
    if (overlapping_features.length > 1) {
        // TODO: In an ideal world we'd be able to show the user a photo of each
        // of the assets and ask them to pick one.
        // Instead, we tell the user there are multiple things here
        // and ask them to describe the asset in the description field.
        var $p = $("#overlapping_features_msg");
        if (!$p.length) {
            $p = $("<p id='overlapping_features_msg' class='hidden box-warning'>" +
            "There is more than one <span class='overlapping_item_name'></span> at this location. " +
            "Please describe which <span class='overlapping_item_name'></span> has the problem clearly.</p>");
            $('#category_meta').before($p).closest('.js-reporting-page').removeClass('js-reporting-page--skip');
        }
        $p.find(".overlapping_item_name").text(this.fixmystreet.asset_item);
        $p.removeClass('hidden');
    } else {
        $("#overlapping_features_msg").addClass('hidden');
    }
};

fixmystreet.assets.northamptonshire.asset_not_found = function() {
    $("#overlapping_features_msg").addClass('hidden');
    if (this.fixmystreet.snap_threshold === "0") {
        // Not a typo, asset selection is not mandatory
        fixmystreet.message_controller.asset_found.call(this);
    } else {
        fixmystreet.message_controller.asset_not_found.call(this);
    }
};

fixmystreet.assets.northamptonshire.highways_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fill: false,
        strokeColor: "#111111",
        strokeOpacity: 0.1,
        strokeWidth: 7
    })
});

fixmystreet.assets.northamptonshire.prow_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fill: false,
        strokeColor: "#115511",
        strokeOpacity: 0.8,
        strokeWidth: 7
    })
});

var northants_barrier_style = $.extend({
    strokeColor: '#1BE547',
    strokeWidth: 4,
}, fixmystreet.assets.style_default_select.defaultStyle);

fixmystreet.assets.northamptonshire.stylemap_barriers = new OpenLayers.StyleMap({
    'default': fixmystreet.assets.style_default,
    'select': new OpenLayers.Style(northants_barrier_style),
    'hover': fixmystreet.assets.style_default_hover
});

fixmystreet.message_controller.add_ignored_body("Northamptonshire Highways");

/* Northumberland */

fixmystreet.assets.northumberland = {};

var ncc_rightsofway_style = new OpenLayers.Style({
    fill: false,
    fillOpacity: 0,
    strokeColor: "#000000",
    strokeOpacity: 0.8,
    strokeWidth: 5
});

var ncc_rightsofway_rules = [
    create_rule(
        function(f) { return f && f.attributes && f.attributes.type && f.attributes.type === 'Footpath'; },
        { strokeColor: '#FF0000', strokeDashstyle: "dash" }
    ),
    create_rule(
        function(f) { return f && f.attributes && f.attributes.type && f.attributes.type === 'Bridleway'; },
        { strokeColor: '#4CE600', strokeDashstyle: "dash" }
    ),
    create_rule(
        function(f) { return f && f.attributes && f.attributes.type && f.attributes.type === 'Byway Open to All Traffic'; },
        { strokeColor: '#B7814A' }
    ),
    create_rule(
        function(f) { return f && f.attributes && f.attributes.type && f.attributes.type === 'Restricted Byway'; },
        { strokeColor: '#F789D8' }
    )
];
ncc_rightsofway_style.addRules(ncc_rightsofway_rules);

fixmystreet.assets.northumberland.rightsofway_stylemap = new OpenLayers.StyleMap({
    'default': ncc_rightsofway_style,
    'select': fixmystreet.assets.style_default_select,
    'hover': fixmystreet.assets.style_default_hover
});

fixmystreet.assets.northumberland.toilets_construct_selected_asset_message = function(asset) {
    var out = 'You have selected ' + this.fixmystreet.asset_item;
    out += " <b>" + asset.attributes.title + '</b>';
    if (asset.attributes.OpeningTimes) {
        out += ", opening times " + asset.attributes.OpeningTimes;
    }
    out += '.';
    return out;
};

/* Oxfordshire */

fixmystreet.assets.oxfordshire = {};

var occ_asset_fillColor = fixmystreet.cobrand === "oxfordshire" ? "#007258" : "#FFFF00";

var occ_default = $.extend({}, fixmystreet.assets.style_default.defaultStyle, {
    fillColor: occ_asset_fillColor
});

var occ_hover = new OpenLayers.Style({
    pointRadius: 8,
    cursor: 'pointer'
});

fixmystreet.assets.oxfordshire.stylemap = new OpenLayers.StyleMap({
    'default': occ_default,
    'select': fixmystreet.assets.style_default_select,
    'hover': occ_hover
});

var occ_ownernames = [
    "LocalAuthority", "CountyCouncil", 'ODS'
];

fixmystreet.assets.oxfordshire.owns_feature = function(f) {
    return f &&
           f.attributes &&
           f.attributes.maintained_by &&
           OpenLayers.Util.indexOf(occ_ownernames, f.attributes.maintained_by) > -1;
};

function occ_does_not_own_feature(f) {
    return !fixmystreet.assets.oxfordshire.owns_feature(f);
}

var occ_owned_default_style = new OpenLayers.Style({
    fillColor: "#868686",
    fillOpacity: 0.6,
    strokeColor: "#000000",
    strokeOpacity: 0.6,
    strokeWidth: 2,
    pointRadius: 4,
    title: 'Not maintained by Oxfordshire County Council. Maintained by ${maintained_by}.'
});

var occ_rule_owned = create_rule(fixmystreet.assets.oxfordshire.owns_feature, {
    fillColor: occ_asset_fillColor,
    pointRadius: 6,
    title: ''
});
var occ_rule_not_owned = create_rule(occ_does_not_own_feature);
occ_owned_default_style.addRules([occ_rule_owned, occ_rule_not_owned]);

fixmystreet.assets.oxfordshire.owned_stylemap = new OpenLayers.StyleMap({
    'default': occ_owned_default_style,
    'select': fixmystreet.assets.style_default_select,
    'hover': occ_hover
});

fixmystreet.assets.oxfordshire.owned_asset_found = function(asset) {
    var is_occ = this.fixmystreet.owns_function(asset);
    if (!is_occ) {
        fixmystreet.message_controller.asset_not_found.call(this);
    } else {
        fixmystreet.message_controller.asset_found.call(this);
    }
};

fixmystreet.assets.oxfordshire.drain_construct_selected_asset_message = function(asset) {
    var junctionInspectionLayer = window.fixmystreet.assets.layers.filter(function(elem) {
        return elem.fixmystreet.body == "Oxfordshire County Council" &&
        elem.fixmystreet.http_options &&
        elem.fixmystreet.http_options.format.featureType == 'junction_inspections';
    });
    var inspection;
    if (junctionInspectionLayer[0]) {
        inspection = junctionInspectionLayer[0].features.filter(function(elem) {
            return elem.attributes.asset_id == asset.attributes.asset_id &&
            occ_format_date(elem.attributes.created) == occ_format_date(asset.attributes.last_inspected);
        });
    }
    var last_clean = '';
    var message = '';
    if (inspection && inspection[0]) {
        if (asset.attributes.last_inspected && (inspection[0].attributes.junction_cleaned === 'true' || inspection[0].attributes.channel_cleaned === 'true')) {
            last_clean = occ_format_date(asset.attributes.last_inspected);
            message = 'This gully was last cleaned on ' + last_clean;
        }
    }
    return message;
};

function occ_format_date(date_field) {
    var regExDate = /([0-9]{4})-([0-9]{2})-([0-9]{2})/;
    var myMatch = regExDate.exec(date_field);
    if (myMatch) {
        return myMatch[3] + '/' + myMatch[2] + '/' + myMatch[1];
    } else {
        return '';
    }
}

// Junction/channel inspection layers (not shown on the map, but used by the layers below)

// When the auto-asset selection of a layer occurs, the data for inspections
// may not have loaded. So make sure we poke for a check when the data comes
// in.
function occ_inspection_layer_loadend() {
    var type = this.fixmystreet.http_options.params.TYPENAME.replace(/_inspections/g, 's');
    var layer = fixmystreet.assets.layers.filter(function(elem) {
        return test_layer_typename(elem.fixmystreet, "Oxfordshire County Council", type);
    });
    layer[0].checkSelected();
}

if (fixmystreet.cobrand == 'oxfordshire' || fixmystreet.cobrand == 'fixmystreet') {
    $(function(){
        var layer;
        layer = fixmystreet.map.getLayersByName('Oxon Drain Inspections')[0];
        if (layer) {
            layer.events.register( 'loadend', layer, occ_inspection_layer_loadend);
        }
    });
}

// Bridges

fixmystreet.assets.oxfordshire.owns_bridge = function(f) {
    return f &&
           f.attributes &&
           f.attributes.MAINTENANCE_AUTHORITY_UID &&
           f.attributes.MAINTENANCE_AUTHORITY_UID == 1;
};

function occ_does_not_own_bridge(f) {
    return !fixmystreet.assets.oxfordshire.owns_bridge(f);
}

var occ_bridge_default_style = new OpenLayers.Style({
    fillColor: "#868686",
    fillOpacity: 0.6,
    strokeColor: "#000000",
    strokeOpacity: 0.6,
    strokeWidth: 2,
    pointRadius: 4,
    title: 'Not maintained by Oxfordshire County Council.'
});

var occ_rule_bridge_owned = create_rule(fixmystreet.assets.oxfordshire.owns_bridge, {
    fillColor: occ_asset_fillColor,
    pointRadius: 6,
    title: ''
});
var occ_rule_bridge_not_owned = create_rule(occ_does_not_own_bridge);
occ_bridge_default_style.addRules([occ_rule_bridge_owned, occ_rule_bridge_not_owned]);

fixmystreet.assets.oxfordshire.bridge_stylemap = new OpenLayers.StyleMap({
    'default': occ_bridge_default_style,
    'select': fixmystreet.assets.style_default_select,
    'hover': occ_hover
});

// Alloy street lighting

var occ_streetlight_select = $.extend({
    label: "${title}",
    fontColor: "#FFD800",
    labelOutlineColor: "black",
    labelOutlineWidth: 3,
    labelYOffset: 69,
    fontSize: '18px',
    fontWeight: 'bold'
}, fixmystreet.assets.style_default_select.defaultStyle);

function oxfordshire_light(f) {
    return f && f.attributes && !f.attributes.private;
}
function oxfordshire_light_not(f) {
    return !oxfordshire_light(f);
}

var occ_light_default_style = new OpenLayers.Style(occ_default);
var occ_rule_light_owned = create_rule(oxfordshire_light);
var occ_rule_light_not_owned = create_rule(oxfordshire_light_not, {
    fillColor: "#868686",
    strokeWidth: 1,
    pointRadius: 4
});
occ_light_default_style.addRules([ occ_rule_light_owned, occ_rule_light_not_owned ]);

fixmystreet.assets.oxfordshire.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': occ_light_default_style,
  'select': new OpenLayers.Style(occ_streetlight_select),
  'hover': occ_hover
});

fixmystreet.assets.oxfordshire.light_construct_selected_asset_message = function(asset) {
    var out = 'You have selected ';
    out += asset.attributes.unit_type || "street light";
    out += " <b>" + asset.attributes.title + '</b>.';
    if (asset.attributes.private) {
        out += " This private street light asset is not under the responsibility of Oxfordshire County Council and therefore we are unable to accept reports for the asset.";
    }
    return out;
};

fixmystreet.assets.oxfordshire.light_asset_found = function(asset) {
    fixmystreet.assets.named_select_action_found.call(this, asset);
    if (asset.attributes.private) {
        fixmystreet.message_controller.asset_not_found.call(this);
        return;
    } else if (fixmystreet.message_controller.asset_found.call(this)) {
        return;
    }

    var lonlat = asset.geometry.getBounds().getCenterLonLat();
    // Features considered overlapping if within 1M of each other
    // TODO: Should zoom/marker size be considered when determining if markers overlap?
    var overlap_threshold = 1;
    var overlapping_features = this.getFeaturesWithinDistance(
        new OpenLayers.Geometry.Point(lonlat.lon, lonlat.lat),
        overlap_threshold
    );
    if (overlapping_features.length > 1) {
        // TODO: In an ideal world we'd be able to show the user a photo of each
        // of the assets and ask them to pick one.
        // However the Alloy API requires authentication for photos which we
        // don't have in FMS JS. Instead, we tell the user there are multiple things here
        // and ask them to describe the asset in the description field.
        var $p = $("#overlapping_features_msg");
        if (!$p.length) {
            $p = $("<p id='overlapping_features_msg' class='hidden box-warning'>" +
            "There is more than one <span class='overlapping_item_name'></span> at this location. " +
            "Please describe which <span class='overlapping_item_name'></span> has the problem clearly.</p>");
            $('#category_meta').before($p).closest('.js-reporting-page').removeClass('js-reporting-page--skip');
        }
        $p.find(".overlapping_item_name").text(this.fixmystreet.asset_item);
        $p.removeClass('hidden');
    } else {
        $("#overlapping_features_msg").addClass('hidden');
    }
};

fixmystreet.assets.oxfordshire.light_asset_not_found = function() {
    $("#overlapping_features_msg").addClass('hidden');
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

/* Peterborough */

var pboro_NEW_TREE_CATEGORY_NAME = 'Request for tree to be planted';
var pboro_UNKNOWN_LIGHT_CATEGORY_NAME = 'Problem with a light not shown on map';

fixmystreet.assets.peterborough = {};

fixmystreet.assets.peterborough.trees_relevant = function(options) {
    return options.group === 'Trees' && options.category !== pboro_NEW_TREE_CATEGORY_NAME;
};

fixmystreet.assets.peterborough.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': fixmystreet.assets.style_default,
  'hover': fixmystreet.assets.style_default_hover,
  'select': fixmystreet.assets.construct_named_select_style("${UNITNO}")
});

fixmystreet.assets.peterborough.lighting_asset_details = function() {
    var a = this.attributes;
    return "street: " + a.FULLSTREET + "\n" +
        "locality: " + a.LOCALITY + "\n" +
        "unitno: " + a.UNITNO + "\n" +
        "unitid: " + a.UNITID;
};

fixmystreet.assets.peterborough.lighting_relevant = function(options) {
    return  ( options.group === 'Street lighting' &&
              options.category !== pboro_UNKNOWN_LIGHT_CATEGORY_NAME
            ) || options.category === "Lighting enquiry";
};
fixmystreet.assets.peterborough.lighting_asset_found = function(asset) {
    fixmystreet.message_controller.asset_found.call(this, asset);
    fixmystreet.assets.named_select_action_found.call(this, asset);
};
fixmystreet.assets.peterborough.lighting_asset_not_found = function() {
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

fixmystreet.assets.peterborough.bin_asset_details = function() {
    var a = this.attributes;
    return a.Reference + ", " + a.Location;
};

// Show a special flytipping/graffiti message on private or leased land, not a
// road. If we're in a leased area, show the message; if we're not on PCC land
// at all, show the message if we're not on a road.

fixmystreet.assets.peterborough.pcc_found = function(layer) {
    pboro_correct_messaging_off(layer);
};
fixmystreet.assets.peterborough.pcc_not_found = function(layer) {
    for ( var i = 0; i < fixmystreet.assets.layers.length; i++ ) {
        var l = fixmystreet.assets.layers[i];
        if ( (l.fixmystreet.name == 'Adopted Highways' || l.fixmystreet.name == 'Pboro National Highways') && l.selected_feature ) {
            pboro_correct_messaging_off(layer);
            return;
        }
    }
    pboro_correct_messaging_on(layer);
};
fixmystreet.assets.peterborough.leased_found = function(layer) {
    pboro_correct_messaging_on(layer);
};
fixmystreet.assets.peterborough.leased_not_found = function(layer) {
    pboro_correct_messaging_off(layer);
};

function pboro_correct_messaging_on(layer) {
    if (layer.fixmystreet.no_asset_msg_id) {
        fixmystreet.message_controller.road_not_found(layer, function() {return true;});
    } else {
        var msg = $(layer.fixmystreet.message_template).html();
        layer.map_messaging.asset = msg;
    }
}

function pboro_correct_messaging_off(layer) {
    if (layer.fixmystreet.no_asset_msg_id) {
        fixmystreet.message_controller.road_found(layer);
    } else {
        delete layer.map_messaging.asset;
    }
}

/* Shropshire */

fixmystreet.assets.shropshire = {};

fixmystreet.assets.shropshire.street_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fill: false,
        strokeColor: "#5555FF",
        strokeOpacity: 0.1,
        strokeWidth: 7
    })
});

fixmystreet.assets.shropshire.street_found = function(layer, asset) {
    fixmystreet.message_controller.road_found(layer, asset.attributes.SITE_CLASS, function(name) {
        if (name == 'PUB' || name === 'PUPI') { return 1; }
        else { return 0; }
    }, "#js-not-council-road");
};
fixmystreet.assets.shropshire.street_not_found = function(layer) {
      fixmystreet.message_controller.road_not_found(layer);
};

// Only parish rows have an owner
function shropshire_light(f) {
    return f &&
           f.attributes &&
           !f.attributes.OWNER;
}
function shropshire_parish_light(f) {
    return !shropshire_light(f);
}

var shropshire_light_default_style = new OpenLayers.Style({
    fillColor: "#868686",
    fillOpacity: 0.6,
    strokeColor: "#000000",
    strokeOpacity: 0.6,
    strokeWidth: 2,
    pointRadius: 4
});
var shropshire_rule_light_owned = create_rule(shropshire_light, {
    fillColor: "#FFFF00",
    pointRadius: 6
});
var shropshire_rule_light_not_owned = create_rule(shropshire_parish_light);
shropshire_light_default_style.addRules([ shropshire_rule_light_owned, shropshire_rule_light_not_owned ]);

fixmystreet.assets.shropshire.streetlight_stylemap = new OpenLayers.StyleMap({
    'default': shropshire_light_default_style,
    'select': fixmystreet.assets.style_default_select,
    'hover': new OpenLayers.Style({
        pointRadius: 8,
        cursor: 'pointer'
    })
});

fixmystreet.assets.shropshire.streetlight_found = function(asset) {
    var controller_fn = shropshire_light(asset) ? 'asset_found' : 'asset_not_found';
    if (asset.attributes.OWNER) {
        this.fixmystreet.no_asset_msg_id = '#sl-owner-' + asset.attributes.FEAT_LABEL + asset.attributes.OWNER.replace(/[^a-zA-Z0-9]/g, '');
        this.fixmystreet.no_asset_message = fixmystreet.assets.shropshire.streetlight_asset_message(asset);
    }
    fixmystreet.message_controller[controller_fn].call(this);
    fixmystreet.assets.named_select_action_found.call(this, asset);
};
fixmystreet.assets.shropshire.streetlight_not_found = function(asset) {
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

fixmystreet.assets.shropshire.streetlight_asset_message = function(asset) {
    var out = 'You have selected streetlight <b>' + asset.attributes.FEAT_LABEL + '</b>.';
    if (asset.attributes.PART_NIGHT === "YES") {
        out += "<br>This light is switched off from 12am until 5.30am.";
    }
    if (asset.attributes.OWNER) {
        out += " This light is the responsibility of " + asset.attributes.OWNER + " and should be reported to them, please see <a href='https://shropshire.gov.uk/committee-services/mgParishCouncilDetails.aspx?bcr=1'>the list of parish councils</a>.";
    }
    return out;
};

/* Surrey */

fixmystreet.assets.surrey = {};

fixmystreet.assets.surrey.road_not_found = function(layer) {
    var currentCategory = fixmystreet.reporting.selectedCategory().category;
    if (!fixmystreet.reporting_data || currentCategory === '') {
        // Skip checks until category has been selected.
        fixmystreet.message_controller.road_found(layer);
        return;
    }
    if (layer.fixmystreet.permissive_categories && layer.fixmystreet.permissive_categories.indexOf(fixmystreet.reporting.selectedCategory().category) !== -1) {
        fixmystreet.message_controller.road_found(layer);
    } else {
        fixmystreet.message_controller.road_not_found(layer);
    }
};

fixmystreet.assets.surrey.countryside_construct_selected_asset_message = function(asset) {
    var type = asset.attributes.FEATURE_TYPE_NAME;
    var loc = asset.attributes.FEATURE_LOCATION;
    if (!type || !loc) {
        return;
    }
    type = type.replace(/s$/, '');
    var prefix = /^[AEIOU]/.test(type) ? 'an' : 'a';
    return 'You have selected ' + prefix + ' <b>' + type + '</b> in ' + loc;
};

/* TfL */

fixmystreet.assets.tfl = {};

function tfl_check_bus_layer(layer, asset) {
    var lonlat = asset.geometry.getBounds().getCenterLonLat();

    var overlap_threshold = 1;
    var overlapping_features = layer.getFeaturesWithinDistance(
        new OpenLayers.Geometry.Point(lonlat.lon, lonlat.lat),
        overlap_threshold
    );
    if (overlapping_features.length) {
        layer.setAttributeFields(overlapping_features[0], true);
    }
}

fixmystreet.assets.tfl.bus_attribute_set = function(asset) {
    var other_layer;
    if (this.name == 'TfL Bus Stops') {
        other_layer = fixmystreet.map.getLayersByName("TfL Bus Shelters")[0];
    } else if (this.name == 'TfL Bus Shelters') {
        other_layer = fixmystreet.map.getLayersByName("TfL Bus Stops")[0];
    }
    if (!other_layer) {
        return;
    }
    tfl_check_bus_layer(other_layer, asset);
};

fixmystreet.assets.tfl.asset_found = function(asset) {
    if (this.name == 'TfL Bus Stations') {
        var $vcs_question = $('#form_Victoria_Area'),
            $page = $vcs_question.closest('.js-reporting-page');
        if ($vcs_question.length && asset.attributes.STOP_NAME != "Victoria Coach Station") {
            $page.addClass('js-reporting-page--skip');
        } else {
            $page.removeClass('js-reporting-page--skip');
        }
    }
    fixmystreet.message_controller.asset_found.call(this, asset);
    fixmystreet.assets.named_select_action_found.call(this, asset);
};
fixmystreet.assets.tfl.asset_not_found = function() {
    fixmystreet.message_controller.asset_not_found.call(this);
    fixmystreet.assets.named_select_action_not_found.call(this);
};

fixmystreet.assets.tfl.construct_selected_asset_message = function(asset) {
    var id = asset.attributes.STOP_CODE || '';
    var road = asset.attributes.ROAD_NAME || '';

    if (!id) {
        // Clicked on a shelter, but always want to show the bus stop ID
        var lonlat = asset.geometry.getBounds().getCenterLonLat();
        var other_layer = fixmystreet.map.getLayersByName("TfL Bus Stops")[0];
        var overlapping_features = other_layer.getFeaturesWithinDistance(
            new OpenLayers.Geometry.Point(lonlat.lon, lonlat.lat), 1);
        if (overlapping_features.length) {
            id = overlapping_features[0].attributes.STOP_CODE;
        }
    }
    if (!id) {
        return;
    }

    var message = ['You have selected', this.fixmystreet.asset_item, '<b>' + id + '</b>'];
    if (road) {
        road = road.replace(/[^-\s]+/g, function(s) { return s.charAt(0).toUpperCase() + s.substring(1).toLowerCase(); });
        message.push('(' + road + ')');
    }
    return message.join(' ');
};

// Roadworks asset layer

fixmystreet.assets.tfl.roadworks_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fillOpacity: 1,
        fillColor: "#FFFF00",
        strokeColor: "#000000",
        strokeOpacity: 0.8,
        strokeWidth: 2,
        pointRadius: 6,
        graphicWidth: 39,
        graphicHeight: 25,
        graphicOpacity: 1,
        externalGraphic: '/cobrands/tfl/warning@2x.png'
    }),
    'hover': new OpenLayers.Style({
        fillColor: "#55BB00",
        externalGraphic: '/cobrands/tfl/warning-green@2x.png'
    }),
    'select': new OpenLayers.Style({
        fillColor: "#55BB00",
        externalGraphic: '/cobrands/tfl/warning-green@2x.png'
    })
});

function tfl_to_ddmmyyyy(date) {
    date = date.toISOString();
    date = date.slice(8, 10) + '/' + date.slice(5, 7) + '/' + date.slice(0, 4);
    return date;
}

fixmystreet.assets.tfl.roadworks_attribute_start = function() {
    return tfl_to_ddmmyyyy(new Date(this.attributes.start_date));
};
fixmystreet.assets.tfl.roadworks_attribute_end = function() {
    return tfl_to_ddmmyyyy(new Date(this.attributes.end_date));
};

fixmystreet.assets.tfl.roadworks_filter_value = function(feature) {
    var red_routes = fixmystreet.map.getLayersByName("Red Routes");
    if (!red_routes.length) {
        return false;
    }
    red_routes = red_routes[0];

    var point = feature.geometry;
    var relevant = !!red_routes.getFeatureAtPoint(point);
    if (!relevant) {
        var nearest = red_routes.getFeaturesWithinDistance(point, 10);
        relevant = nearest.length > 0;
    }
    return relevant;
};

fixmystreet.assets.tfl.roadworks_asset_found = function(feature) {
    this.fixmystreet.actions.asset_not_found.call(this);
    feature.layer = this;
    var attr = feature.attributes,
        start = tfl_to_ddmmyyyy(new Date(attr.start_date)),
        end = tfl_to_ddmmyyyy(new Date(attr.end_date)),
        summary = attr.summary,
        desc = attr.description;

    var $msg = $('<div class="js-roadworks-message js-roadworks-message-' + this.id + ' box-warning"></div>');
    var $dl = $("<dl></dl>").appendTo($msg);
    if (attr.promoter) {
        $dl.append("<dt>Responsibility</dt>");
        $dl.append($("<dd></dd>").text(attr.promoter));
    }
    $dl.append("<dt>Summary</dt>");
    $dl.append($("<dd></dd>").text(summary));
    if (desc) {
        $dl.append("<dt>Description</dt>");
        $dl.append($("<dd></dd>").text(desc));
    }
    $dl.append("<dt>Dates</dt>");
    var $dates = $("<dd></dd>").appendTo($dl);
    $dates.text(start + " until " + end);
    $msg.prependTo('#js-post-category-messages');
};

fixmystreet.assets.tfl.roadworks_asset_not_found = function() {
    $(".js-roadworks-message-" + this.id).remove();
};

/* Red routes (TLRN) asset layer & handling for disabling form when red route
   is not selected for specific categories.
   This comes after the point assets so that any asset is deselected by the
   time the check for the red-route only categories is run.
 */

fixmystreet.assets.tfl.tlrn_stylemap = new OpenLayers.StyleMap({
    'default': new OpenLayers.Style({
        fillColor: "#ff0000",
        fillOpacity: 0.3,
        strokeColor: "#ff0000",
        strokeOpacity: 1,
        strokeWidth: 2
    })
});

/*
    Reports in these categories can only be made on a red route.
*/
var tlrn_categories = document.getElementById('tlrn-categories');
if (tlrn_categories) {
    tlrn_categories = JSON.parse(tlrn_categories.dataset.tlrnCategories);
} else {
    tlrn_categories = [];
}

function is_tlrn_category_only(category, bodies) {
    return OpenLayers.Util.indexOf(tlrn_categories, category) > -1 &&
        OpenLayers.Util.indexOf(bodies, 'TfL') > -1 &&
        bodies.length <= 1;
}

var a13dbfo_categories = tlrn_categories.concat([
    "Flytipping (TfL)",
    "Graffiti / Flyposting on traffic light (non-offensive)",
    "Graffiti / Flyposting on traffic light (offensive)"
]);

function is_a13dbfo_category(category, bodies) {
    return OpenLayers.Util.indexOf(a13dbfo_categories, category) > -1 &&
        OpenLayers.Util.indexOf(bodies, 'TfL') > -1 &&
        bodies.length <= 1;
}

fixmystreet.assets.tfl.red_routes_not_found = function(layer) {
    // Only care about this on TfL cobrand
    if (fixmystreet.cobrand !== 'tfl') {
        return;
    }
    var category = fixmystreet.reporting.selectedCategory().category;
    if (is_tlrn_category_only(category, fixmystreet.bodies)) {
        fixmystreet.message_controller.road_not_found(layer);
    } else {
        fixmystreet.message_controller.road_found(layer);
    }
};

$(function(){
    var layer = fixmystreet.map.getLayersByName('Red Routes')[0];
    if (layer) {
        layer.events.register( 'loadend', layer, function(){
            // The roadworks layer may have finished loading before this layer, so
            // ensure the filters to only show markers that intersect with a red route
            // are re-applied.
            var roadworks = fixmystreet.map.getLayersByName("Roadworks");
            if (roadworks.length) {
                // .redraw() reapplies filters without issuing any new requests
                roadworks[0].redraw();
            }
        });
    }
    // One of the bus stop/shelter layers could have loaded before the other,
    // and a feature auto-selected already, and we need the data from both
    // layers, so make sure we poke it after the second layer loads
    layers = fixmystreet.map.getLayersByName(/TfL Bus/);
    $.each(layers, function(i, layer) {
        layer.events.register( 'loadend', layer, function(){
            var feature = fixmystreet.assets.selectedFeature();
            if (feature) {
                tfl_check_bus_layer(this, feature);
            }
        });
    });
});

fixmystreet.assets.tfl.a13_found = function(layer) {
    // Only care about this on TfL cobrand
    if (fixmystreet.cobrand !== 'tfl') {
        return;
    }
    // "Other (TfL)" has a stopper message set in the admin"
    $('#js-category-stopper').remove();
    var category = fixmystreet.reporting.selectedCategory().category;
    if (is_a13dbfo_category(category, fixmystreet.bodies)) {
        fixmystreet.message_controller.road_not_found(layer);
        var body = new RegExp('&body=.*');
        ($('#a13dbfolink').attr('href', $('#a13dbfolink').attr('href').replace(body, '&body=' +  encodeURIComponent(window.location.href))));
    } else {
        fixmystreet.message_controller.road_found(layer);
    }
};

fixmystreet.assets.tfl.construct_bus_station_selected_asset_message = function(asset) {
    var name = asset.attributes.STOP_NAME || asset.attributes.SITE_NAME || '';

    if (!name) {
        return;
    }

    var message = ['You have selected', this.fixmystreet.asset_item, '<b>' + name + '</b>'];
    return message.join(' ');
};


/* Thamesmead */

fixmystreet.assets.thamesmead = {};
fixmystreet.assets.thamesmead.streetlight_stylemap = new OpenLayers.StyleMap({
  'default': fixmystreet.assets.style_default,
  'hover': fixmystreet.assets.style_default_hover,
  'select': fixmystreet.assets.construct_named_select_style("${feature_id}")
});

})();
