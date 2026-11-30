<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }

function weedopolis_mp_update_state( WP_REST_Request $request ) {
    $room_id = sanitize_text_field( $request['room_id'] );
    $player = weedopolis_mp_auth_player( $request, $room_id );
    if ( is_wp_error( $player ) ) { return $player; }
    // Never trust client-supplied balances, dice, ownership or state snapshots.
    // A server-owned action reducer must be implemented before enabling writes.
    return new WP_Error( 'weedopolis_authoritative_actions_unavailable', 'Online turn actions are not enabled yet.', array( 'status' => 501 ) );
}
