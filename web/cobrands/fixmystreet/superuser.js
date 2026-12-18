// jshint esversion: 11

(function(){

const toggle = document.getElementById('js-map-layers-debugging');
if (!toggle || !fixmystreet.assets?.layers.length) {
    return;
}

/* Try and display a nice enough name from the layer information available */
function layer_name(layer) {
    const http = layer?.fixmystreet?.http_options;
    return layer?.fixmystreet?.wfs_feature || http?.params?.TYPENAME || http?.params?.layer || layer.name;
}

/* this is the debug line being clicked */
function update_debug_line() {
    const layer = this.layer;
    const off = this.style.textDecoration === 'line-through';
    if (off) {
        this.style.textDecoration = null;
        layer.logging = true;
        fixmystreet.active_layer = layer;
    } else {
        this.style.textDecoration = 'line-through';
        layer.logging = false;
        delete fixmystreet.active_layer;
    }
    if (layer.styleMap === fixmystreet.assets.stylemap_invisible) {
        if (off) {
            const col = `hsl(${Math.floor(Math.random() * 360)}, 75%, 50%)`;
            layer.style = { fillColor: col, strokeColor: col };
            this.style.color = col;
        } else {
            delete layer.style;
            this.style.color = '#fff';
        }
        layer.redraw();
    }
}

/* this is the layer changing visibility */
function update_debug_line_visibility() {
    const line = document.getElementById('debugging-' + this.id);
    line.style.display = this.getVisibility() ? 'block' : 'none';
}

fixmystreet.log = function(...args) {
    if (this.logging) {
        const name = layer_name(this);
        console.log(name, ...args, this);
    }
};

/* Set up the panel */
const block = toggle.querySelector('div');
for (let i = 0; i < fixmystreet.assets.layers.length; i++) {
    const layer = fixmystreet.assets.layers[i];
    const entry = document.createElement('div');
    entry.id = 'debugging-' + layer.id;
    entry.layer = layer;
    entry.textContent = layer_name(layer);
    entry.style.textDecoration = 'line-through';
    if (!layer.getVisibility()) {
        entry.style.display = 'none';
    }
    entry.addEventListener('click', update_debug_line);
    block.appendChild(entry);
    layer.events.register('visibilitychanged', layer, update_debug_line_visibility);
}

})();
