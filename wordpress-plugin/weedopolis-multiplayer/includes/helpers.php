<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function weedopolis_mp_now() {
    return current_time( 'mysql', true );
}

function weedopolis_mp_code() {
    return strtoupper( substr( wp_generate_password( 10, false, false ), 0, 6 ) );
}

function weedopolis_mp_id( $prefix ) {
    return $prefix . '_' . wp_generate_uuid4();
}

function weedopolis_mp_json( $value ) {
    return wp_json_encode( $value );
}

function weedopolis_mp_read_json( $value ) {
    $decoded = json_decode( $value, true );
    return is_array( $decoded ) ? $decoded : array();
}

/** Authenticate a room-scoped player without exposing credentials in URLs. */
function weedopolis_mp_auth_player( WP_REST_Request $request, $room_id ) {
    global $wpdb;
    $id = $request->get_header( 'X-Weedopolis-Player' );
    $token = $request->get_header( 'X-Weedopolis-Token' );
    if ( ! is_string( $id ) || ! is_string( $token ) || strlen( $id ) > 64 || strlen( $token ) > 128 || $id === '' || $token === '' ) {
        return new WP_Error( 'weedopolis_auth_required', 'Player credentials required.', array( 'status' => 401 ) );
    }
    $players = weedopolis_mp_table( 'players' );
    $player = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM $players WHERE room_id = %s AND player_id = %s", $room_id, $id ), ARRAY_A );
    if ( ! $player || ! hash_equals( (string) $player['player_token'], $token ) ) {
        return new WP_Error( 'weedopolis_auth_invalid', 'Invalid room credentials.', array( 'status' => 403 ) );
    }
    return $player;
}

function weedopolis_mp_public_player( $player ) {
    return array_intersect_key( $player, array_flip( array( 'player_id', 'display_name', 'is_host', 'ready', 'connected', 'last_seen_at' ) ) );
}
