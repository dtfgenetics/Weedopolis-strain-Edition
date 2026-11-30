<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function weedopolis_mp_read_room( WP_REST_Request $request ) {
    global $wpdb;
    $code = sanitize_text_field( $request['code'] );
    $rooms = weedopolis_mp_table( 'rooms' );
    $room = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM $rooms WHERE invite_code = %s", $code ), ARRAY_A );

    if ( ! $room ) {
        return new WP_Error( 'weedopolis_room_not_found', 'Room not found.', array( 'status' => 404 ) );
    }

    $player = weedopolis_mp_auth_player( $request, $room['room_id'] );
    if ( is_wp_error( $player ) ) { return $player; }
    $players = weedopolis_mp_table( 'players' );
    $states = weedopolis_mp_table( 'game_states' );
    $wpdb->update( $players, array( 'connected' => 1, 'last_seen_at' => weedopolis_mp_now() ), array( 'room_id' => $room['room_id'], 'player_id' => $player['player_id'] ) );
    $members = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM $players WHERE room_id = %s ORDER BY is_host DESC, player_id ASC", $room['room_id'] ), ARRAY_A );
    $state = $wpdb->get_row( $wpdb->prepare( "SELECT state_version, phase, current_player_id, state_json FROM $states WHERE room_id = %s", $room['room_id'] ), ARRAY_A );
    if ( ! $state ) { return new WP_Error( 'weedopolis_state_not_found', 'Game state not found.', array( 'status' => 404 ) ); }
    $state['state_json'] = weedopolis_mp_read_json( $state['state_json'] );
    $response = rest_ensure_response( array( 'room' => $room, 'players' => array_map( 'weedopolis_mp_public_player', $members ), 'state' => $state ) );
    $response->header( 'Cache-Control', 'private, no-store' );
    return $response;
}
