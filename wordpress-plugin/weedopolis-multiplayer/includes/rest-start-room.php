<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }
function weedopolis_mp_start_room( WP_REST_Request $request ) {
    global $wpdb;
    $rooms = weedopolis_mp_table( 'rooms' );
    $players = weedopolis_mp_table( 'players' );
    $code = strtoupper( sanitize_text_field( $request['code'] ) );
    if ( false === $wpdb->query( 'START TRANSACTION' ) ) { return new WP_Error( 'weedopolis_storage', 'Storage unavailable.', array( 'status' => 503 ) ); }
    try {
        $room = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM $rooms WHERE invite_code = %s FOR UPDATE", $code ), ARRAY_A );
        if ( ! $room ) { return new WP_Error( 'weedopolis_room_not_found', 'Room not found.', array( 'status' => 404 ) ); }
        $player = weedopolis_mp_auth_player( $request, $room['room_id'] );
        if ( is_wp_error( $player ) ) { return $player; }
        if ( $player['player_id'] !== $room['host_player_id'] ) { return new WP_Error( 'weedopolis_host_only', 'Only the host may start.', array( 'status' => 403 ) ); }
        if ( $room['status'] !== 'lobby' || ( ! empty( $room['expires_at'] ) && $room['expires_at'] <= weedopolis_mp_now() ) ) { return new WP_Error( 'weedopolis_room_closed', 'Lobby closed.', array( 'status' => 409 ) ); }
        $members = $wpdb->get_results( $wpdb->prepare( "SELECT ready FROM $players WHERE room_id = %s FOR UPDATE", $room['room_id'] ), ARRAY_A );
        if ( ! is_array( $members ) || count( $members ) < 2 || count( $members ) > (int) $room['max_players'] || count( array_filter( $members, function ( $m ) { return (int) $m['ready'] !== 1; } ) ) ) {
            return new WP_Error( 'weedopolis_not_ready', 'All players must be ready (at least two).', array( 'status' => 409 ) );
        }
        // No client snapshot may initialize an authoritative match.
        return new WP_Error( 'weedopolis_authoritative_actions_unavailable', 'Online game engine not enabled.', array( 'status' => 501 ) );
    } finally { $wpdb->query( 'ROLLBACK' ); }
}
