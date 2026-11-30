import assert from 'node:assert/strict';
import fs from 'node:fs';

const provider = JSON.parse(fs.readFileSync('data/multiplayer_provider.json', 'utf8'));
assert.equal(provider.preferred_provider, 'wordpress_rest_polling');
assert.equal(provider.rest_namespace, 'weedopolis/v1');
assert(provider.required_endpoints.includes('POST /rooms'));
assert(provider.required_endpoints.includes('GET /rooms/{code}'));

const adapter = fs.readFileSync('src/games/weedopolis/multiplayer/wordpress-rest-adapter.js', 'utf8');
assert(adapter.includes('createWordPressRestMultiplayerAdapter'));
assert(adapter.includes('assertMultiplayerAdapter'));

const plugin = fs.readFileSync('wordpress-plugin/weedopolis-multiplayer/weedopolis-multiplayer.php', 'utf8');
assert(plugin.includes('Plugin Name: Weedopolis Multiplayer'));
assert(plugin.includes('rest_api_init'));

const rest = fs.readFileSync('wordpress-plugin/weedopolis-multiplayer/includes/rest.php', 'utf8');
assert(rest.includes('register_rest_route'));
assert(rest.includes('weedopolis/v1'));
assert(rest.includes('/rooms'));
assert(rest.includes('/join'));
assert(rest.includes('/state'));

const schema = fs.readFileSync('wordpress-plugin/weedopolis-multiplayer/includes/schema.php', 'utf8');
for (const table of ['rooms', 'players', 'game_states', 'events']) {
  assert(schema.includes(`'${table}'`));
}
assert(schema.includes('dbDelta'));
assert(schema.includes('weedopolis_mp_table'));

console.log('wordpress multiplayer validation passed');

const includes = 'wordpress-plugin/weedopolis-multiplayer/includes/';
const helpers = fs.readFileSync(includes+'helpers.php','utf8');
const read = fs.readFileSync(includes+'rest-read-room.php','utf8');
const write = fs.readFileSync(includes+'rest-update-state.php','utf8');
assert(helpers.includes('hash_equals'));
assert(helpers.includes('WHERE room_id = %s AND player_id = %s'));
assert(read.includes('weedopolis_mp_auth_player'));
assert(read.includes('weedopolis_mp_public_player'));
assert(read.includes('private, no-store'));
assert(write.includes('weedopolis_mp_auth_player'));
assert(write.includes('weedopolis_authoritative_actions_unavailable'));
assert(!write.includes('$wpdb->update'));
console.log('multiplayer secure-room source contract passed; live database integration not covered');
