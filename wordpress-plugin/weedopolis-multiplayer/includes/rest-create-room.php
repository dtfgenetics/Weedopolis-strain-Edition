<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }
function weedopolis_mp_create_room( WP_REST_Request $request ) {
    global $wpdb;
    $body = $request->get_json_params();
    $name = sanitize_text_field( $body['hostName'] ?? 'Host' );
    $max = $body['maxPlayers'] ?? 6;
    if ( $name === '' || strlen( $name ) > 120 || ! is_int( $max ) || $max < 2 || $max > 8 ) { return new WP_Error( 'weedopolis_invalid_room', 'Invalid name or player capacity.', array( 'status' => 400 ) ); }
    $code = weedopolis_mp_code(); $id = weedopolis_mp_id( 'room' ); $host = weedopolis_mp_id( 'p' );
    $token = wp_generate_password( 48, false, false ); $now = weedopolis_mp_now();
    $room = array( 'room_id' => $id, 'invite_code' => $code, 'invite_url' => add_query_arg( 'game', $code, home_url( '/games/weedopolis/' ) ), 'host_player_id' => $host, 'status' => 'lobby', 'max_players' => $max, 'created_at' => $now, 'updated_at' => $now, 'expires_at' => gmdate( 'Y-m-d H:i:s', time() + DAY_IN_SECONDS ) );
    if ( false === $wpdb->query( 'START TRANSACTION' ) ) { return new WP_Error( 'weedopolis_storage', 'Storage unavailable.', array( 'status' => 503 ) ); }
    try {
        if ( 1 !== $wpdb->insert( weedopolis_mp_table( 'rooms' ), $room ) ||
             1 !== $wpdb->insert( weedopolis_mp_table( 'players' ), array( 'player_id' => $host, 'room_id' => $id, 'display_name' => $name, 'player_token' => $token, 'is_host' => 1, 'ready' => 0, 'connected' => 1, 'last_seen_at' => $now ) ) ||
             1 !== $wpdb->insert( weedopolis_mp_table( 'game_states' ), array( 'room_id' => $id, 'state_version' => 1, 'phase' => 'lobby', 'current_player_id' => '', 'state_json' => weedopolis_mp_json( array( 'phase' => 'lobby', 'players' => array() ) ), 'updated_at' => $now ) ) ||
             false === $wpdb->query( 'COMMIT' ) ) { return new WP_Error( 'weedopolis_storage', 'Unable to create room. Retry shortly.', array( 'status' => 503 ) ); }
        $response = rest_ensure_response( array( 'room' => $room, 'player' => array( 'player_id' => $host, 'player_token' => $token ) ) );
        $response->header( 'Cache-Control', 'private, no-store' ); return $response;
    } finally { $wpdb->query( 'ROLLBACK' ); }
}
