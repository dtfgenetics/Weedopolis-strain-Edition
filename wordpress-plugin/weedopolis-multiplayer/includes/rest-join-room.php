<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }

function weedopolis_mp_join_room( WP_REST_Request $request ) {
    global $wpdb;
    $code = strtoupper( sanitize_text_field( $request['code'] ) );
    $body = $request->get_json_params();
    $name = sanitize_text_field( $body['player']['display_name'] ?? $body['player']['name'] ?? 'Player' );
    if ( $name === '' || strlen( $name ) > 120 ) {
        return new WP_Error( 'weedopolis_name_invalid', 'Enter a valid player name.', array( 'status' => 400 ) );
    }
    $rooms = weedopolis_mp_table( 'rooms' );
    $players = weedopolis_mp_table( 'players' );
    // Serialize admissions by locking the room row inside an InnoDB transaction.
    if ( false === $wpdb->query( 'START TRANSACTION' ) ) {
        return new WP_Error( 'weedopolis_storage', 'Room storage unavailable.', array( 'status' => 503 ) );
    }
    try {
        $room = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM $rooms WHERE invite_code = %s FOR UPDATE", $code ), ARRAY_A );
        if ( ! $room ) { return new WP_Error( 'weedopolis_room_not_found', 'Room not found.', array( 'status' => 404 ) ); }
        if ( $room['status'] !== 'lobby' || ( ! empty( $room['expires_at'] ) && $room['expires_at'] <= weedopolis_mp_now() ) ) {
            return new WP_Error( 'weedopolis_room_closed', 'This room is no longer accepting players.', array( 'status' => 409 ) );
        }
        $count = $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM $players WHERE room_id = %s", $room['room_id'] ) );
        if ( $count === null || intval( $count ) >= intval( $room['max_players'] ) ) {
            return new WP_Error( 'weedopolis_room_full', 'Room is full or unavailable.', array( 'status' => 409 ) );
        }
        $player_id = weedopolis_mp_id( 'p' );
        $player_token = wp_generate_password( 32, false, false );
        $inserted = $wpdb->insert( $players, array(
            'player_id' => $player_id, 'room_id' => $room['room_id'], 'display_name' => $name,
            'player_token' => $player_token, 'is_host' => 0, 'ready' => 0, 'connected' => 1,
            'last_seen_at' => weedopolis_mp_now(),
        ) );
        if ( $inserted !== 1 || false === $wpdb->query( 'COMMIT' ) ) {
            return new WP_Error( 'weedopolis_storage', 'Unable to join room.', array( 'status' => 503 ) );
        }
        $response = rest_ensure_response( array( 'room' => $room, 'player' => array( 'player_id' => $player_id, 'player_token' => $player_token ) ) );
        $response->header( 'Cache-Control', 'private, no-store' );
        return $response;
    } finally { $wpdb->query( 'ROLLBACK' ); }
}
