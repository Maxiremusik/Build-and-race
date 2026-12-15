const worlds = [
  { id: 'coast', name: 'Küsteninsel' },
  { id: 'neon', name: 'Neonstadt' },
  { id: 'canyon', name: 'Wüsten-Canyon' },
];

export const world = id => worlds.find(item => item.id === id) ?? worlds[0];
export const cover = id => '/assets/' + world(id).id + '-hero.webp';
export const courseArt = (id, theme) =>
  ['skyport-rush', 'caldera-rift', 'tidal-viaduct', 'midnight-express', 'summit-run'].includes(id)
    ? '/assets/' + id + '.webp'
    : cover(theme);

export function backgroundChoices(selected, legend = 'Hintergrund') {
  return '<fieldset class="background-choices"><legend>' + legend + '</legend>' +
    worlds.map(({ id, name }) => '<label><img alt="" src="' + cover(id) + '"><span>' +
      '<input type="radio" name="background" value="' + id + '"' +
      (id === selected ? ' checked' : '') + '>' + name + '</span></label>').join('') + '</fieldset>';
}
