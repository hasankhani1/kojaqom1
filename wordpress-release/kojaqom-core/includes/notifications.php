<?php
/**
 * Email (`wp_mail`) & Built-in Iranian SMS Notification Engine (Melipayamak + Kavenegar) for KojaQom Core.
 *
 * - Supports native Kavenegar (`api.kavenegar.com`) and Melipayamak (`rest.payamak-panel.com`) REST APIs.
 * - Supports both standard SMS sending and pattern/lookup service lines (Verify Lookup / BaseServiceNumber).
 * - Keeps credentials strictly server-side with `wp-config.php` constant overrides.
 * - Fires `kojaqom_notification_dispatched` on every event for further extensibility.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Resolve the primary administrator notification email address.
 */
function kojaqom_get_admin_notify_email(): string {
	$settings = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	$email    = sanitize_email( (string) ( $settings['contact_email'] ?? '' ) );
	if ( '' !== $email ) {
		return $email;
	}
	return sanitize_email( (string) get_option( 'admin_email', '' ) );
}

/**
 * Normalize an Iranian mobile number to `09xxxxxxxxx`. Returns empty string if invalid.
 */
function kojaqom_normalize_iran_mobile( string $phone ): string {
	$fa = array( '۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩' );
	$en = array( '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9' );
	$s  = str_replace( $fa, $en, trim( $phone ) );
	$s  = preg_replace( '/[^0-9]/', '', $s );

	if ( 0 === strpos( $s, '0098' ) ) {
		$s = '0' . substr( $s, 4 );
	} elseif ( 0 === strpos( $s, '98' ) && 12 === strlen( $s ) ) {
		$s = '0' . substr( $s, 2 );
	} elseif ( 10 === strlen( $s ) && '9' === $s[0] ) {
		$s = '0' . $s;
	}

	if ( ! preg_match( '/^09[0-9]{9}$/', $s ) ) {
		return '';
	}

	return $s;
}

/**
 * Resolve Kavenegar API key safely (constant takes priority over DB setting).
 */
function kojaqom_get_kavenegar_api_key(): string {
	if ( defined( 'KOJAQOM_KAVENEGAR_API_KEY' ) && '' !== trim( (string) KOJAQOM_KAVENEGAR_API_KEY ) ) {
		return trim( (string) KOJAQOM_KAVENEGAR_API_KEY );
	}
	$s   = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	$raw = trim( (string) ( $s['kavenegar_api_key'] ?? '' ) );
	return function_exists( 'kojaqom_decrypt_secret' ) ? kojaqom_decrypt_secret( $raw ) : $raw;
}

/**
 * Resolve Melipayamak credentials safely (constants take priority over DB settings).
 *
 * @return array{username:string, password:string, from:string, body_id:string}
 */
function kojaqom_get_melipayamak_config(): array {
	$s        = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	$username = ( defined( 'KOJAQOM_MELIPAYAMAK_USERNAME' ) && '' !== trim( (string) KOJAQOM_MELIPAYAMAK_USERNAME ) )
		? trim( (string) KOJAQOM_MELIPAYAMAK_USERNAME )
		: trim( (string) ( $s['melipayamak_username'] ?? '' ) );
	$raw_pass = trim( (string) ( $s['melipayamak_password'] ?? '' ) );
	$password = ( defined( 'KOJAQOM_MELIPAYAMAK_PASSWORD' ) && '' !== trim( (string) KOJAQOM_MELIPAYAMAK_PASSWORD ) )
		? trim( (string) KOJAQOM_MELIPAYAMAK_PASSWORD )
		: ( function_exists( 'kojaqom_decrypt_secret' ) ? kojaqom_decrypt_secret( $raw_pass ) : $raw_pass );

	return array(
		'username' => $username,
		'password' => $password,
		'from'     => trim( (string) ( $s['melipayamak_from'] ?? '' ) ),
		'body_id'  => preg_replace( '/[^0-9]/', '', (string) ( $s['melipayamak_body_id'] ?? '' ) ),
	);
}

/**
 * Check whether an SMS provider is both selected AND configured with real credentials.
 * Prevents displaying SMS OTP login boxes when API keys/credentials have not been set yet.
 */
function kojaqom_is_sms_ready(): bool {
	$s        = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	$provider = sanitize_key( (string) ( $s['sms_provider'] ?? '' ) );

	if ( 'kavenegar' === $provider ) {
		return '' !== kojaqom_get_kavenegar_api_key();
	}

	if ( 'melipayamak' === $provider ) {
		$mp = kojaqom_get_melipayamak_config();
		if ( '' === $mp['username'] || '' === $mp['password'] ) {
			return false;
		}
		// Ready if either a sender line or at least one pattern bodyId is configured.
		$has_pattern = '' !== $mp['body_id']
			|| '' !== preg_replace( '/[^0-9]/', '', (string) ( $s['melipayamak_body_id_otp'] ?? '' ) );
		return '' !== $mp['from'] || $has_pattern;
	}

	return false;
}

/**
 * Resolve optional Cloudflare Turnstile keys (wp-config constants override DB settings).
 *
 * @return array{enabled:bool, site_key:string, secret_key:string}
 */
function kojaqom_get_turnstile_config(): array {
	$s        = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	$site_key = ( defined( 'KOJAQOM_TURNSTILE_SITE_KEY' ) && '' !== trim( (string) KOJAQOM_TURNSTILE_SITE_KEY ) )
		? trim( (string) KOJAQOM_TURNSTILE_SITE_KEY )
		: trim( (string) ( $s['turnstile_site_key'] ?? '' ) );
	$raw_sec  = trim( (string) ( $s['turnstile_secret_key'] ?? '' ) );
	$sec_key  = ( defined( 'KOJAQOM_TURNSTILE_SECRET_KEY' ) && '' !== trim( (string) KOJAQOM_TURNSTILE_SECRET_KEY ) )
		? trim( (string) KOJAQOM_TURNSTILE_SECRET_KEY )
		: ( function_exists( 'kojaqom_decrypt_secret' ) ? kojaqom_decrypt_secret( $raw_sec ) : $raw_sec );

	return array(
		'enabled'    => '' !== $site_key && '' !== $sec_key,
		'site_key'   => $site_key,
		'secret_key' => $sec_key,
	);
}

/**
 * Verify a Cloudflare Turnstile token when Turnstile is enabled in settings.
 * Returns true automatically when Turnstile is disabled so public forms work out of the box.
 */
function kojaqom_verify_turnstile_token( string $token ): bool {
	$cfg = kojaqom_get_turnstile_config();
	if ( ! $cfg['enabled'] ) {
		return true;
	}

	$token = trim( $token );
	if ( '' === $token || ! function_exists( 'wp_safe_remote_post' ) ) {
		return false;
	}

	$body = array(
		'secret'   => $cfg['secret_key'],
		'response' => $token,
	);
	if ( function_exists( 'kojaqom_get_client_ip' ) ) {
		$body['remoteip'] = kojaqom_get_client_ip();
	}

	$res = wp_safe_remote_post(
		'https://challenges.cloudflare.com/turnstile/v0/siteverify',
		array(
			'timeout' => 8,
			'body'    => $body,
		)
	);
	if ( is_wp_error( $res ) ) {
		return false;
	}

	$json = json_decode( (string) wp_remote_retrieve_body( $res ), true );
	return is_array( $json ) && ! empty( $json['success'] );
}

/**
 * Resolve the event-specific SMS pattern/template for Kavenegar (`template`) or Melipayamak (`bodyId`).
 * Falls back to the provider's default general pattern when an event-specific pattern is not set.
 *
 * @param string               $provider  'kavenegar' or 'melipayamak'.
 * @param string               $event_key Event identifier (e.g. 'auth.otp', 'payment.verified', 'ticket.owner_reply').
 * @param array<string, mixed> $settings  Optional preloaded site settings.
 */
function kojaqom_resolve_sms_pattern( string $provider, string $event_key, array $settings = array() ): string {
	$s = ! empty( $settings ) ? $settings : ( function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array() );

	$event_group_map = array(
		'auth.otp'              => 'otp',
		'payment.verified'      => 'payment',
		'payment.admin_receipt' => 'payment',
		'ticket.admin_alert'    => 'ticket',
		'ticket.owner_reply'    => 'ticket',
		'lead.created'          => 'lead',
		'lead.published'        => 'lead',
		'contact.received'      => 'lead',
		'claim.approved'        => 'lead',
		'plan.expiring_soon'    => 'expiry',
		'plan.expired'          => 'expiry',
	);
	$group = $event_group_map[ $event_key ] ?? '';

	if ( 'kavenegar' === $provider ) {
		if ( '' !== $group ) {
			$specific = trim( (string) ( $s[ 'kavenegar_template_' . $group ] ?? '' ) );
			if ( '' !== $specific ) {
				return $specific;
			}
		}
		return trim( (string) ( $s['kavenegar_template'] ?? '' ) );
	}

	if ( 'melipayamak' === $provider ) {
		if ( '' !== $group ) {
			$specific = preg_replace( '/[^0-9]/', '', (string) ( $s[ 'melipayamak_body_id_' . $group ] ?? '' ) );
			if ( '' !== $specific ) {
				return $specific;
			}
		}
		return preg_replace( '/[^0-9]/', '', (string) ( $s['melipayamak_body_id'] ?? '' ) );
	}

	return '';
}

/**
 * Send an SMS via the active Iranian SMS gateway (Kavenegar or Melipayamak).
 *
 * @param string               $phone   Target mobile number.
 * @param string               $message Plain-text Persian SMS body.
 * @param array<string, mixed> $context Optional metadata (`tokens` array for pattern/lookup templates).
 * @return array{ok:bool, provider:string, message_id?:string, error?:string}
 */
function kojaqom_send_sms( string $phone, string $message, array $context = array() ): array {
	$s        = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	$provider = sanitize_key( (string) ( $s['sms_provider'] ?? '' ) );

	if ( ! in_array( $provider, array( 'kavenegar', 'melipayamak' ), true ) ) {
		return array( 'ok' => false, 'provider' => 'none', 'error' => 'سامانه پیامکی در تنظیمات فعال نشده است.' );
	}

	$mobile = kojaqom_normalize_iran_mobile( $phone );
	if ( '' === $mobile ) {
		return array( 'ok' => false, 'provider' => $provider, 'error' => 'شماره موبایل معتبر نیست (فرمت صحیح: 09xxxxxxxxx).' );
	}

	if ( ! function_exists( 'wp_safe_remote_post' ) ) {
		return array( 'ok' => false, 'provider' => $provider, 'error' => 'محیط ارسال درخواست HTTP وردپرس در دسترس نیست.' );
	}

	$clean_msg = mb_substr( trim( wp_strip_all_tags( $message ) ), 0, 420 );

	$event_key = sanitize_text_field( (string) ( $context['event'] ?? 'manual_sms' ) );
	$log_sms   = static function ( array $result ) use ( $mobile, $event_key, $clean_msg ): array {
		if ( function_exists( 'kojaqom_log_system_event' ) ) {
			kojaqom_log_system_event(
				array(
					'log_type'  => 'sms',
					'event_key' => $event_key,
					'provider'  => (string) ( $result['provider'] ?? '' ),
					'recipient' => $mobile,
					'status'    => ! empty( $result['ok'] ) ? 'ok' : 'failed',
					'ref_id'    => (string) ( $result['message_id'] ?? '' ),
					'summary'   => ! empty( $result['ok'] ) ? mb_substr( $clean_msg, 0, 180 ) : (string) ( $result['error'] ?? 'خطای ارسال پیامک' ),
					'details'   => $clean_msg,
				)
			);
		}
		return $result;
	};

	// 1. Kavenegar REST API (`https://api.kavenegar.com/v1/{API-KEY}/...`).
	if ( 'kavenegar' === $provider ) {
		$api_key  = kojaqom_get_kavenegar_api_key();
		$sender   = trim( (string) ( $s['kavenegar_sender'] ?? '' ) );
		$template = kojaqom_resolve_sms_pattern( 'kavenegar', $event_key, $s );

		if ( '' === $api_key ) {
			return $log_sms( array( 'ok' => false, 'provider' => 'kavenegar', 'error' => 'کلید API کاوه‌نگار تنظیم نشده است.' ) );
		}

		$tokens = isset( $context['tokens'] ) && is_array( $context['tokens'] ) ? array_values( $context['tokens'] ) : array();
		if ( '' !== $template && ! empty( $tokens ) ) {
			$url  = 'https://api.kavenegar.com/v1/' . rawurlencode( $api_key ) . '/verify/lookup.json';
			$body = array(
				'receptor' => $mobile,
				'template' => $template,
				'token'    => preg_replace( '/\s+/', '-', sanitize_text_field( (string) $tokens[0] ) ),
			);
			if ( isset( $tokens[1] ) && '' !== (string) $tokens[1] ) {
				$body['token2'] = preg_replace( '/\s+/', '-', sanitize_text_field( (string) $tokens[1] ) );
			}
			if ( isset( $tokens[2] ) && '' !== (string) $tokens[2] ) {
				$body['token3'] = preg_replace( '/\s+/', '-', sanitize_text_field( (string) $tokens[2] ) );
			}
		} else {
			$url  = 'https://api.kavenegar.com/v1/' . rawurlencode( $api_key ) . '/sms/send.json';
			$body = array(
				'receptor' => $mobile,
				'message'  => $clean_msg,
			);
			if ( '' !== $sender ) {
				$body['sender'] = $sender;
			}
		}

		$res = wp_safe_remote_post(
			$url,
			array(
				'timeout' => 12,
				'body'    => $body,
			)
		);

		if ( is_wp_error( $res ) ) {
			return $log_sms( array( 'ok' => false, 'provider' => 'kavenegar', 'error' => 'خطا در برقراری ارتباط با سرور کاوه‌نگار.' ) );
		}

		$json   = json_decode( (string) wp_remote_retrieve_body( $res ), true );
		$status = (int) ( $json['return']['status'] ?? 0 );
		if ( 200 === $status ) {
			$msg_id = (string) ( $json['entries'][0]['messageid'] ?? '' );
			return $log_sms( array( 'ok' => true, 'provider' => 'kavenegar', 'message_id' => $msg_id ) );
		}

		$err_msg = sanitize_text_field( (string) ( $json['return']['message'] ?? 'خطا در ارسال پیامک از کاوه‌نگار.' ) );
		return $log_sms( array( 'ok' => false, 'provider' => 'kavenegar', 'error' => $err_msg ) );
	}

	// 2. Melipayamak REST API (`https://rest.payamak-panel.com/api/SendSMS/...`).
	$mp = kojaqom_get_melipayamak_config();
	if ( '' === $mp['username'] || '' === $mp['password'] ) {
		return $log_sms( array( 'ok' => false, 'provider' => 'melipayamak', 'error' => 'نام کاربری یا رمز عبور سامانه ملی‌پیامک تنظیم نشده است.' ) );
	}

	$tokens  = isset( $context['tokens'] ) && is_array( $context['tokens'] ) ? array_values( $context['tokens'] ) : array();
	$body_id = kojaqom_resolve_sms_pattern( 'melipayamak', $event_key, $s );
	if ( '' !== $body_id && ! empty( $tokens ) ) {
		$url     = 'https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber';
		$payload = array(
			'username' => $mp['username'],
			'password' => $mp['password'],
			'to'       => $mobile,
			'bodyId'   => (int) $body_id,
			'text'     => implode( ';', array_map( 'sanitize_text_field', $tokens ) ),
		);
	} else {
		if ( '' === $mp['from'] ) {
			return $log_sms( array( 'ok' => false, 'provider' => 'melipayamak', 'error' => 'شماره خط ارسال‌کننده ملی‌پیامک تنظیم نشده است.' ) );
		}
		$url     = 'https://rest.payamak-panel.com/api/SendSMS/SendSMS';
		$payload = array(
			'username' => $mp['username'],
			'password' => $mp['password'],
			'to'       => $mobile,
			'from'     => $mp['from'],
			'text'     => $clean_msg,
			'isFlash'  => false,
		);
	}

	$res = wp_safe_remote_post(
		$url,
		array(
			'timeout' => 12,
			'headers' => array(
				'Content-Type' => 'application/json',
				'Accept'       => 'application/json',
			),
			'body'    => wp_json_encode( $payload ),
		)
	);

	if ( is_wp_error( $res ) ) {
		return $log_sms( array( 'ok' => false, 'provider' => 'melipayamak', 'error' => 'خطا در برقراری ارتباط با سرور ملی‌پیامک.' ) );
	}

	$json   = json_decode( (string) wp_remote_retrieve_body( $res ), true );
	$ret    = (int) ( $json['RetStatus'] ?? 0 );
	$strret = strtolower( (string) ( $json['StrRetStatus'] ?? '' ) );
	if ( 1 === $ret || 'ok' === $strret ) {
		return $log_sms( array( 'ok' => true, 'provider' => 'melipayamak', 'message_id' => sanitize_text_field( (string) ( $json['Value'] ?? '' ) ) ) );
	}

	$err_msg = sanitize_text_field( (string) ( $json['StrRetStatus'] ?? 'خطا در ارسال پیامک از ملی‌پیامک.' ) );
	return $log_sms( array( 'ok' => false, 'provider' => 'melipayamak', 'error' => $err_msg ) );
}

/**
 * Automatically dispatch SMS notifications for enabled events via Kavenegar or Melipayamak.
 */
add_action(
	'kojaqom_notification_dispatched',
	static function ( string $event, string $to_email, string $subject, string $message, array $context ): void {
		$s        = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
		$provider = sanitize_key( (string) ( $s['sms_provider'] ?? '' ) );
		if ( ! in_array( $provider, array( 'kavenegar', 'melipayamak' ), true ) ) {
			return;
		}

		$is_lead_event    = in_array( $event, array( 'lead.created', 'lead.published', 'contact.received', 'claim.approved' ), true );
		$is_ticket_event  = in_array( $event, array( 'ticket.admin_alert', 'ticket.owner_reply' ), true );
		$is_payment_event = in_array( $event, array( 'payment.verified', 'payment.admin_receipt' ), true );
		$is_expiry_event  = in_array( $event, array( 'plan.expiring_soon', 'plan.expired' ), true );

		if ( $is_lead_event && empty( $s['sms_events_lead'] ) ) {
			return;
		}
		if ( $is_ticket_event && empty( $s['sms_events_ticket'] ) ) {
			return;
		}
		if ( $is_payment_event && empty( $s['sms_events_payment'] ) ) {
			return;
		}
		if ( $is_expiry_event && empty( $s['sms_events_expiry'] ) ) {
			return;
		}

		$admin_events = array( 'lead.created', 'contact.received', 'ticket.admin_alert', 'payment.admin_receipt' );
		$target_phone = in_array( $event, $admin_events, true )
			? (string) ( $s['sms_admin_phone'] ?? '' )
			: (string) ( $context['phone'] ?? '' );

		if ( '' === $target_phone ) {
			return;
		}

		$sms_text         = ! empty( $context['sms_text'] )
			? (string) $context['sms_text']
			: ( $subject . "\n" . mb_substr( $message, 0, 220 ) );
		$context['event'] = $event;

		kojaqom_send_sms( $target_phone, $sms_text, $context );
	},
	10,
	5
);

/**
 * Dispatch an RTL Persian email via `wp_mail` and trigger SMS-ready action hook.
 *
 * @param string               $event    Machine-readable event key.
 * @param string               $to_email Recipient email address.
 * @param string               $subject  Email subject line.
 * @param string               $message  Plain-text Persian message body.
 * @param array<string, mixed> $context  Extra structured data (phone, place_id, ref_id, tokens, sms_text).
 */
function kojaqom_send_notification( string $event, string $to_email, string $subject, string $message, array $context = array() ): bool {
	$site_title = function_exists( 'kojaqom_get_site_settings' )
		? (string) ( kojaqom_get_site_settings()['site_title'] ?? 'کجاقم' )
		: 'کجاقم';

	$full_subject = '[' . $site_title . '] ' . wp_strip_all_tags( $subject );
	$clean_email  = sanitize_email( $to_email );
	$sent         = false;

	if ( '' !== $clean_email && function_exists( 'wp_mail' ) ) {
		$html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;line-height:1.9;">'
			. '<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">'
			. '<div style="border-bottom:3px solid #0f766e;padding-bottom:12px;margin-bottom:16px;font-weight:700;font-size:16px;color:#0f766e;">'
			. esc_html( $site_title )
			. '</div>'
			. '<div style="white-space:pre-line;font-size:14px;">' . esc_html( $message ) . '</div>'
			. '<div style="margin-top:20px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">'
			. esc_html( home_url( '/' ) )
			. '</div></div></div>';

		$sent = (bool) wp_mail(
			$clean_email,
			$full_subject,
			$html,
			array( 'Content-Type: text/html; charset=UTF-8' )
		);
	}

	/**
	 * Action hook for built-in SMS gateways (Melipayamak & Kavenegar) or external integrations.
	 */
	do_action( 'kojaqom_notification_dispatched', $event, $clean_email, $full_subject, $message, $context );

	return $sent;
}

/**
 * Notify admin of a new public place submission.
 */
function kojaqom_notify_new_submission( int $lead_id, string $business_name, string $owner_name, string $phone ): void {
	$body = sprintf(
		"درخواست ثبت مکان جدید در سامانه کجاقم ثبت شد:\n\nنام مکان: %s\nنام مالک/رابط: %s\nشماره تماس: %s\nشناسه سرنخ: #%d\n\nبرای بررسی و تایید به پنل CRM وردپرس مراجعه کنید:\n%s",
		$business_name,
		$owner_name,
		$phone,
		$lead_id,
		admin_url( 'admin.php?page=kojaqom-crm-leads' )
	);
	kojaqom_send_notification(
		'lead.created',
		kojaqom_get_admin_notify_email(),
		'درخواست ثبت مکان جدید: ' . $business_name,
		$body,
		array(
			'lead_id'  => $lead_id,
			'phone'    => $phone,
			'sms_text' => sprintf( "کجاقم: درخواست ثبت مکان جدید «%s» (%s - %s) ثبت شد.", $business_name, $owner_name, $phone ),
			'tokens'   => array( $business_name, $phone ),
		)
	);
}

/**
 * Notify admin of a new public Contact Us message.
 */
function kojaqom_notify_contact_message( string $name, string $contact_info, string $subject, string $message ): void {
	$body = sprintf(
		"پیام جدیدی از فرم تماس با ما دریافت شد:\n\nفرستنده: %s\nراه ارتباطی: %s\nموضوع: %s\n\nمتن پیام:\n%s",
		$name,
		$contact_info,
		$subject ?: 'بدون موضوع',
		$message
	);
	kojaqom_send_notification(
		'contact.received',
		kojaqom_get_admin_notify_email(),
		'پیام جدید از تماس با ما: ' . ( $subject ?: $name ),
		$body,
		array(
			'contact_info' => $contact_info,
			'sms_text'     => sprintf( "کجاقم: پیام جدید تماس با ما از %s (%s)", $name, $contact_info ),
			'tokens'       => array( $name, $contact_info ),
		)
	);
}

/**
 * Notify business owner when their submitted lead is published as a live place.
 */
function kojaqom_notify_lead_published( object $owner, int $place_id ): void {
	$place_title = get_the_title( $place_id );
	$place_url   = get_permalink( $place_id ) ?: home_url( '/' );
	$portal_url  = kojaqom_get_page_url( 'business_portal', 'business-portal' );
	$body        = sprintf(
		"سلام %s عزیز،\n\nصفحه اختصاصی کسب‌وکار «%s» با موفقیت در کجاقم منتشر شد.\n\nمشاهده صفحه مکان:\n%s\n\nورود به پرتال مدیریت کسب‌وکار:\n%s",
		(string) $owner->name,
		$place_title,
		$place_url,
		$portal_url
	);
	kojaqom_send_notification(
		'lead.published',
		(string) ( $owner->email ?? '' ),
		'صفحه کسب‌وکار شما در کجاقم منتشر شد',
		$body,
		array(
			'owner_id' => (int) $owner->id,
			'place_id' => $place_id,
			'phone'    => (string) ( $owner->phone ?? '' ),
			'sms_text' => sprintf( "کجاقم: صفحه کسب‌وکار «%s» منتشر شد. جهت مدیریت به پرتال اصناف مراجعه کنید.", $place_title ),
			'tokens'   => array( $place_title ),
		)
	);
}

/**
 * Notify admin or owner on ticket creation / reply.
 */
function kojaqom_notify_ticket_event( int $ticket_id, string $subject, string $body_text, string $recipient_email, bool $to_admin = true, string $phone = '' ): void {
	$link = $to_admin
		? admin_url( 'admin.php?page=kojaqom-crm-tickets&ticket_id=' . $ticket_id )
		: kojaqom_get_page_url( 'business_portal', 'business-portal' );

	$title = $to_admin
		? sprintf( 'تیکت جدید / پاسخ در تیکت #%d: %s', $ticket_id, $subject )
		: sprintf( 'پاسخ پشتیبانی به تیکت #%d: %s', $ticket_id, $subject );

	$msg = sprintf(
		"%s\n\nمتن پیام:\n%s\n\nمشاهده و ادامه گفتگو:\n%s",
		$title,
		$body_text,
		$link
	);

	kojaqom_send_notification(
		$to_admin ? 'ticket.admin_alert' : 'ticket.owner_reply',
		$recipient_email,
		$title,
		$msg,
		array(
			'ticket_id' => $ticket_id,
			'phone'     => $phone,
			'sms_text'  => $to_admin
				? sprintf( "کجاقم: پیام جدید در تیکت #%d (%s)", $ticket_id, $subject )
				: sprintf( "کجاقم: پاسخ پشتیبانی برای تیکت #%d ثبت شد.", $ticket_id ),
			'tokens'    => array( (string) $ticket_id ),
		)
	);
}

/**
 * Notify owner and admin on verified payment (ZarinPal or Zibal) with bank RefID.
 */
function kojaqom_notify_payment_verified( ?object $owner, int $place_id, string $plan_type, int $amount_toman, string $ref_id ): void {
	$place_title = $place_id > 0 ? get_the_title( $place_id ) : 'حساب کسب‌وکار';
	$owner_name  = $owner ? (string) $owner->name : 'صاحب کسب‌وکار';
	$owner_email = $owner ? (string) ( $owner->email ?? '' ) : '';
	$owner_phone = $owner ? (string) ( $owner->phone ?? '' ) : '';

	$receipt = sprintf(
		"رسید پرداخت آنلاین پکیج تبلیغاتی کجاقم\n\nنام مشترک: %s\nمکان: %s\nپکیج فعال‌شده: %s (۳۰ روزه)\nمبلغ پرداختی: %s تومان\nکد رهگیری بانکی (RefID): %s",
		$owner_name,
		$place_title,
		strtoupper( $plan_type ),
		number_format_i18n( $amount_toman ),
		$ref_id ?: 'ثبت‌شده'
	);

	if ( '' !== $owner_email || '' !== $owner_phone ) {
		kojaqom_send_notification(
			'payment.verified',
			$owner_email,
			'رسید پرداخت و فعال‌سازی پکیج ' . strtoupper( $plan_type ),
			$receipt,
			array(
				'place_id' => $place_id,
				'ref_id'   => $ref_id,
				'phone'    => $owner_phone,
				'amount'   => $amount_toman,
				'sms_text' => sprintf( "کجاقم: پرداخت پکیج %s برای «%s» تایید شد. کد رهگیری: %s", strtoupper( $plan_type ), $place_title, $ref_id ?: '-' ),
				'tokens'   => array( $ref_id ?: 'OK', strtoupper( $plan_type ) ),
			)
		);
	}

	kojaqom_send_notification(
		'payment.admin_receipt',
		kojaqom_get_admin_notify_email(),
		'پرداخت موفق جدید: ' . strtoupper( $plan_type ) . ' (' . $place_title . ')',
		$receipt,
		array(
			'place_id' => $place_id,
			'ref_id'   => $ref_id,
			'amount'   => $amount_toman,
			'sms_text' => sprintf( "کجاقم: پرداخت موفق %s تومان (%s) برای «%s» - رهگیری: %s", number_format_i18n( $amount_toman ), strtoupper( $plan_type ), $place_title, $ref_id ?: '-' ),
			'tokens'   => array( $ref_id ?: 'OK', (string) $amount_toman ),
		)
	);
}
