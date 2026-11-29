<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }
function weedopolis_mp_player_ready( WP_REST_Request $request ) {
    global $wpdb;
    $rooms = weedopolis_mp_table( 'rooms' );
    $players = weedopolis_mp_table( 'players' );
    $code = sanitize_text_field( $request['code'] );
    $room = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM $rooms WHERE invite_code = %s", $code ), ARRAY_A );
    if ( ! $room ) { return new WP_Error( 'weedopolis_room_not_found', 'Room not found.', array( 'status' => 404 ) ); }
    $player = weedopolis_mp_auth_player( $request, $room['room_id'] );
    if ( is_wp_error( $player ) ) { return $player; }
    $body = $request->get_json_params();
    if ( ! isset( $body['ready'] ) || ! is_bool( $body['ready'] ) ) { return new WP_Error( 'weedopolis_ready_invalid', 'Ready must be boolean.', array( 'status' => 400 ) ); }
    // Conditional update prevents readiness changes after lobby closes.
    $changed = $wpdb->query( $wpdb->prepare( "UPDATE $players p INNER JOIN $rooms r ON p.room_id=r.room_id SET p.ready=%d, p.last_seen_at=%s WHERE p.player_id=%s AND p.room_id=%s AND r.status='lobby'", $body['ready'] ? 1 : 0, weedopolis_mp_now(), $player['player_id'], $room['room_id'] ) );
    if ( false === $changed ) { return new WP_Error( 'weedopolis_storage', 'Unable to update readiness.', array( 'status' => 503 ) ); }
    return weedopolis_mp_read_room( $request );
}
