<?php
/**
 * Native JWT Authentication for WordPress REST API (HS256, Access + Rotating Refresh Tokens).
 *
 * Compatible with the standard WordPress `jwt-auth/v1` contract (`POST /wp-json/jwt-auth/v1/token`,
 * `POST /wp-json/jwt-auth/v1/token/validate`) and extended under `kojaqom/v1/jwt/*` with
 * single-use refresh token rotation, per-token/global revocation, password-change invalidation,
 * cPanel Apache/LiteSpeed Authorization header recovery, and allowlisted CORS.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * URL-safe Base64 encode (RFC 7515).
 */
function kojaqom_jwt_b64url_encode( string $raw ): string {
	return rtrim( strtr( base64_encode( $raw ), '+/', '-_' ), '=' );
}

/**
 * Strict URL-safe Base64 decode (RFC 7515).
 */
function kojaqom_jwt_b64url_decode( string $encoded ) {
	if ( '' === $encoded || 1 !== preg_match( '/^[A-Za-z0-9\-_]+$/', $encoded ) ) {
		return false;
	}
	$padded = strtr( $encoded, '-_', '+/' );
	$rem    = strlen( $padded ) % 4;
	if ( $rem > 0 ) {
		$padded .= str_repeat( '=', 4 - $rem );
	}
	return base64_decode( $padded, true );
}

/**
 * Check whether JWT Authentication for WP REST API is enabled.
 */
function kojaqom_jwt_is_enabled(): bool {
	$settings = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	return ! isset( $settings['jwt_auth_enabled'] ) || ! empty( $settings['jwt_auth_enabled'] );
}

/**
 * Resolve the JWT HS256 signing secret safely.
 * Priority: `JWT_AUTH_SECRET_KEY` / `KOJAQOM_JWT_AUTH_SECRET_KEY` constant -> encrypted DB CSPRNG key.
 */
function kojaqom_jwt_get_secret(): string {
	if ( defined( 'JWT_AUTH_SECRET_KEY' ) && strlen( trim( (string) JWT_AUTH_SECRET_KEY ) ) >= 32 ) {
		return trim( (string) JWT_AUTH_SECRET_KEY );
	}
	if ( defined( 'KOJAQOM_JWT_AUTH_SECRET_KEY' ) && strlen( trim( (string) KOJAQOM_JWT_AUTH_SECRET_KEY ) ) >= 32 ) {
		return trim( (string) KOJAQOM_JWT_AUTH_SECRET_KEY );
	}

	$stored = (string) get_option( 'kojaqom_jwt_secret_key', '' );
	if ( '' !== $stored ) {
		$plain = function_exists( 'kojaqom_decrypt_secret' ) ? kojaqom_decrypt_secret( $stored ) : $stored;
		if ( strlen( $plain ) >= 32 ) {
			return $plain;
		}
	}

	return kojaqom_jwt_rotate_secret( false );
}

/**
 * Generate and persist a new CSPRNG JWT signing secret (invalidates all existing tokens).
 */
function kojaqom_jwt_rotate_secret( bool $log_audit = true ): string {
	try {
		$secret = bin2hex( random_bytes( 48 ) );
	} catch ( Exception $e ) {
		$salt   = function_exists( 'wp_salt' ) ? (string) wp_salt( 'auth' ) : ( defined( 'AUTH_KEY' ) ? (string) AUTH_KEY : 'kq' );
		$secret = hash( 'sha512', $salt . '|' . uniqid( 'kqjwt_', true ) . '|' . microtime( true ) );
	}

	$to_store = function_exists( 'kojaqom_encrypt_secret' ) ? kojaqom_encrypt_secret( $secret ) : $secret;
	update_option( 'kojaqom_jwt_secret_key', $to_store );

	if ( $log_audit && function_exists( 'kojaqom_log_system_event' ) ) {
		kojaqom_log_system_event(
			array(
				'log_type'  => 'audit',
				'event_key' => 'jwt.secret_rotated',
				'status'    => 'ok',
				'summary'   => 'کلید امضای JWT چرخش داده شد و تمام توکن‌های قبلی باطل شدند.',
			)
		);
	}

	return $secret;
}

/**
 * Retrieve the user's current JWT token version (incremented on password change or global revoke).
 */
function kojaqom_jwt_get_user_version( int $user_id ): int {
	$ver = (int) get_user_meta( $user_id, 'kojaqom_jwt_token_version', true );
	return max( 1, $ver );
}

/**
 * Increment a user's JWT token version and purge stored refresh tokens (logs out all API/mobile sessions).
 */
function kojaqom_jwt_bump_user_version( int $user_id ): int {
	if ( $user_id <= 0 ) {
		return 1;
	}
	$next = kojaqom_jwt_get_user_version( $user_id ) + 1;
	update_user_meta( $user_id, 'kojaqom_jwt_token_version', $next );
	update_user_meta( $user_id, 'kojaqom_jwt_refresh_tokens', array() );
	return $next;
}

/**
 * Sign a JWT payload with HS256 exclusively.
 *
 * @param array<string, mixed> $claims JWT payload claims.
 */
function kojaqom_jwt_encode( array $claims ): string {
	$header = array(
		'typ' => 'JWT',
		'alg' => 'HS256',
	);
	$h64    = kojaqom_jwt_b64url_encode( (string) json_encode( $header, JSON_UNESCAPED_SLASHES ) );
	$p64    = kojaqom_jwt_b64url_encode( (string) json_encode( $claims, JSON_UNESCAPED_SLASHES ) );
	$sig    = hash_hmac( 'sha256', $h64 . '.' . $p64, kojaqom_jwt_get_secret(), true );
	$s64    = kojaqom_jwt_b64url_encode( $sig );
	return $h64 . '.' . $p64 . '.' . $s64;
}

/**
 * Verify and decode a JWT token (strictly HS256, checks issuer, exp/nbf, revocation, user version).
 *
 * @param string $token         Raw JWT string.
 * @param string $expected_type 'access' or 'refresh'.
 * @return array<string, mixed>|WP_Error
 */
function kojaqom_jwt_decode( string $token, string $expected_type = 'access' ) {
	if ( ! kojaqom_jwt_is_enabled() ) {
		return new WP_Error( 'jwt_auth_disabled', 'احراز هویت JWT در تنظیمات سیستم غیرفعال است.', array( 'status' => 403 ) );
	}

	$token = trim( $token );
	$parts = explode( '.', $token );
	if ( 3 !== count( $parts ) ) {
		return new WP_Error( 'jwt_auth_bad_format', 'ساختار توکن JWT نامعتبر است.', array( 'status' => 401 ) );
	}

	list( $h64, $p64, $s64 ) = $parts;
	$header_json             = kojaqom_jwt_b64url_decode( $h64 );
	$payload_json            = kojaqom_jwt_b64url_decode( $p64 );
	$sig_raw                 = kojaqom_jwt_b64url_decode( $s64 );

	if ( false === $header_json || false === $payload_json || false === $sig_raw ) {
		return new WP_Error( 'jwt_auth_bad_encoding', 'کدگذاری توکن JWT نامعتبر است.', array( 'status' => 401 ) );
	}

	$header  = json_decode( $header_json, true );
	$payload = json_decode( $payload_json, true );
	if ( ! is_array( $header ) || ! is_array( $payload ) ) {
		return new WP_Error( 'jwt_auth_bad_json', 'محتوای توکن JWT معتبر نیست.', array( 'status' => 401 ) );
	}

	// Strict algorithm pinning: prevent `alg: none` and asymmetric key confusion attacks.
	if ( 'HS256' !== ( $header['alg'] ?? '' ) || 'JWT' !== ( $header['typ'] ?? '' ) ) {
		return new WP_Error( 'jwt_auth_invalid_alg', 'الگوریتم امضای توکن مجاز نیست.', array( 'status' => 401 ) );
	}

	$expected_sig = hash_hmac( 'sha256', $h64 . '.' . $p64, kojaqom_jwt_get_secret(), true );
	if ( ! hash_equals( $expected_sig, $sig_raw ) ) {
		return new WP_Error( 'jwt_auth_invalid_signature', 'امضای توکن JWT معتبر نیست.', array( 'status' => 401 ) );
	}

	$now    = time();
	$leeway = 15;
	$exp    = isset( $payload['exp'] ) ? (int) $payload['exp'] : 0;
	$nbf    = isset( $payload['nbf'] ) ? (int) $payload['nbf'] : 0;

	if ( $exp <= 0 || ( $exp + $leeway ) < $now ) {
		return new WP_Error( 'jwt_auth_expired_token', 'توکن JWT منقضی شده است. لطفاً توکن را تمدید کنید یا مجدداً وارد شوید.', array( 'status' => 401 ) );
	}
	if ( $nbf > 0 && ( $nbf - $leeway ) > $now ) {
		return new WP_Error( 'jwt_auth_not_yet_valid', 'زمان اعتبار این توکن هنوز شروع نشده است.', array( 'status' => 401 ) );
	}

	$expected_iss = rtrim( home_url( '/' ), '/' );
	$token_iss    = rtrim( (string) ( $payload['iss'] ?? '' ), '/' );
	if ( '' === $token_iss || ! hash_equals( $expected_iss, $token_iss ) ) {
		return new WP_Error( 'jwt_auth_invalid_issuer', 'صادرکننده توکن JWT با این سامانه تطابق ندارد.', array( 'status' => 401 ) );
	}

	$token_type = (string) ( $payload['token_type'] ?? 'access' );
	if ( $token_type !== $expected_type ) {
		return new WP_Error( 'jwt_auth_wrong_token_type', 'نوع توکن ارسالی برای این عملیات مجاز نیست.', array( 'status' => 401 ) );
	}

	$user_id = (int) ( $payload['data']['user']['id'] ?? $payload['sub'] ?? 0 );
	if ( $user_id <= 0 ) {
		return new WP_Error( 'jwt_auth_bad_subject', 'شناسه کاربر در توکن JWT یافت نشد.', array( 'status' => 401 ) );
	}

	$jti = (string) ( $payload['jti'] ?? '' );
	if ( '' === $jti || get_transient( 'kq_jwt_rev_' . md5( $jti ) ) ) {
		return new WP_Error( 'jwt_auth_revoked_token', 'این توکن قبلاً لغو شده است.', array( 'status' => 401 ) );
	}

	$user = get_userdata( $user_id );
	if ( ! $user ) {
		return new WP_Error( 'jwt_auth_user_not_found', 'کاربر مرتبط با این توکن یافت نشد.', array( 'status' => 401 ) );
	}

	$token_ver = (int) ( $payload['ver'] ?? 0 );
	if ( $token_ver !== kojaqom_jwt_get_user_version( $user_id ) ) {
		return new WP_Error( 'jwt_auth_revoked_token', 'نشست این توکن به دلیل تغییر رمز عبور یا خروج سراسری باطل شده است.', array( 'status' => 401 ) );
	}

	return $payload;
}

/**
 * Generate a pair of Access + Refresh JWT tokens for a validated WordPress user.
 *
 * @return array<string, mixed>
 */
function kojaqom_jwt_issue_token_pair( WP_User $user ): array {
	$settings        = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	$access_ttl_min  = max( 5, min( 1440, (int) ( $settings['jwt_access_ttl_minutes'] ?? 60 ) ) );
	$refresh_ttl_day = max( 1, min( 90, (int) ( $settings['jwt_refresh_ttl_days'] ?? 14 ) ) );

	$now     = time();
	$iss     = rtrim( home_url( '/' ), '/' );
	$ver     = kojaqom_jwt_get_user_version( (int) $user->ID );
	$a_exp   = $now + ( $access_ttl_min * MINUTE_IN_SECONDS );
	$r_exp   = $now + ( $refresh_ttl_day * DAY_IN_SECONDS );
	$a_jti   = bin2hex( random_bytes( 16 ) );
	$r_jti   = bin2hex( random_bytes( 16 ) );

	$access_claims = array(
		'iss'        => $iss,
		'iat'        => $now,
		'nbf'        => $now,
		'exp'        => $a_exp,
		'jti'        => $a_jti,
		'sub'        => (int) $user->ID,
		'token_type' => 'access',
		'ver'        => $ver,
		'data'       => array(
			'user' => array(
				'id' => (int) $user->ID,
			),
		),
	);

	$refresh_claims = array(
		'iss'        => $iss,
		'iat'        => $now,
		'nbf'        => $now,
		'exp'        => $r_exp,
		'jti'        => $r_jti,
		'sub'        => (int) $user->ID,
		'token_type' => 'refresh',
		'ver'        => $ver,
		'data'       => array(
			'user' => array(
				'id' => (int) $user->ID,
			),
		),
	);

	// Persist hashed refresh token JTI in user meta (max 10 active sessions, prune expired).
	$stored = get_user_meta( (int) $user->ID, 'kojaqom_jwt_refresh_tokens', true );
	$list   = is_array( $stored ) ? $stored : array();
	$clean  = array();
	foreach ( $list as $hash => $exp_ts ) {
		if ( (int) $exp_ts > $now ) {
			$clean[ (string) $hash ] = (int) $exp_ts;
		}
	}
	$clean[ hash( 'sha256', $r_jti ) ] = $r_exp;
	if ( count( $clean ) > 10 ) {
		asort( $clean );
		$clean = array_slice( $clean, -10, 10, true );
	}
	update_user_meta( (int) $user->ID, 'kojaqom_jwt_refresh_tokens', $clean );

	return array(
		'token'              => kojaqom_jwt_encode( $access_claims ),
		'refresh_token'      => kojaqom_jwt_encode( $refresh_claims ),
		'token_type'         => 'Bearer',
		'expires_in'         => $access_ttl_min * MINUTE_IN_SECONDS,
		'refresh_expires_in' => $refresh_ttl_day * DAY_IN_SECONDS,
		'user_id'            => (int) $user->ID,
		'user_email'         => (string) $user->user_email,
		'user_nicename'      => (string) ( $user->user_nicename ?? $user->user_login ),
		'user_display_name'  => (string) $user->display_name,
		'roles'              => array_values( (array) $user->roles ),
	);
}

/**
 * Extract Bearer token from Authorization header (supports Apache/cPanel CGI & LiteSpeed).
 */
function kojaqom_jwt_get_bearer_from_request( ?WP_REST_Request $request = null ): string {
	$header = '';
	if ( $request instanceof WP_REST_Request && method_exists( $request, 'get_header' ) ) {
		$header = (string) $request->get_header( 'authorization' );
	}
	if ( '' === $header && ! empty( $_SERVER['HTTP_AUTHORIZATION'] ) ) {
		$header = (string) $_SERVER['HTTP_AUTHORIZATION'];
	}
	if ( '' === $header && ! empty( $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ) ) {
		$header = (string) $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
	}
	if ( '' === $header && function_exists( 'getallheaders' ) ) {
		$all = getallheaders();
		if ( is_array( $all ) ) {
			foreach ( $all as $k => $v ) {
				if ( 0 === strcasecmp( (string) $k, 'Authorization' ) ) {
					$header = (string) $v;
					break;
				}
			}
		}
	}

	if ( '' !== $header && preg_match( '/^\s*Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)\s*$/i', $header, $m ) ) {
		return trim( $m[1] );
	}

	return '';
}

/**
 * Determine whether the current HTTP request targets the WordPress REST API.
 */
function kojaqom_jwt_is_rest_request(): bool {
	if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
		return true;
	}
	$uri    = isset( $_SERVER['REQUEST_URI'] ) ? (string) $_SERVER['REQUEST_URI'] : '';
	$prefix = function_exists( 'rest_get_url_prefix' ) ? '/' . trim( (string) rest_get_url_prefix(), '/' ) . '/' : '/wp-json/';
	return '' !== $uri && ( false !== strpos( $uri, $prefix ) || isset( $_GET['rest_route'] ) );
}

/**
 * Authenticate WordPress REST API requests carrying a valid `Authorization: Bearer <JWT>` header.
 */
add_filter(
	'determine_current_user',
	static function ( $user_id ) {
		$GLOBALS['kojaqom_jwt_auth_error'] = null;

		if ( ! empty( $user_id ) ) {
			return $user_id;
		}
		if ( ! kojaqom_jwt_is_rest_request() ) {
			return $user_id;
		}

		// Do not intercept token issuance or refresh endpoints with an old Authorization header.
		$uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) $_SERVER['REQUEST_URI'] : '';
		if (
			false !== strpos( $uri, '/jwt-auth/v1/token' ) && false === strpos( $uri, '/jwt-auth/v1/token/validate' )
			|| false !== strpos( $uri, '/kojaqom/v1/jwt/token' )
			|| false !== strpos( $uri, '/kojaqom/v1/jwt/refresh' )
		) {
			return $user_id;
		}

		$token = kojaqom_jwt_get_bearer_from_request();
		if ( '' === $token ) {
			return $user_id;
		}

		$decoded = kojaqom_jwt_decode( $token, 'access' );
		if ( is_wp_error( $decoded ) ) {
			$GLOBALS['kojaqom_jwt_auth_error'] = $decoded;
			return $user_id;
		}

		$uid = (int) ( $decoded['data']['user']['id'] ?? $decoded['sub'] ?? 0 );
		return $uid > 0 ? $uid : $user_id;
	},
	20
);

/**
 * Surface explicit JWT authentication errors on REST requests where a Bearer token was supplied.
 */
add_filter(
	'rest_authentication_errors',
	static function ( $result ) {
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		if ( isset( $GLOBALS['kojaqom_jwt_auth_error'] ) && is_wp_error( $GLOBALS['kojaqom_jwt_auth_error'] ) ) {
			return $GLOBALS['kojaqom_jwt_auth_error'];
		}
		return $result;
	},
	20
);

/**
 * Automatically invalidate all JWT tokens for a user when their password is reset or changed.
 */
add_action(
	'password_reset',
	static function ( $user ): void {
		if ( $user instanceof WP_User && $user->ID > 0 ) {
			kojaqom_jwt_bump_user_version( (int) $user->ID );
		}
	},
	10,
	1
);

add_action(
	'profile_update',
	static function ( int $user_id, $old_user_data = null ): void {
		if ( $user_id <= 0 || ! ( $old_user_data instanceof WP_User ) ) {
			return;
		}
		$new_user = get_userdata( $user_id );
		if ( $new_user instanceof WP_User && $new_user->user_pass !== $old_user_data->user_pass ) {
			kojaqom_jwt_bump_user_version( $user_id );
		}
	},
	10,
	2
);

/**
 * Match an HTTP Origin header strictly against the admin-configured allowlist (never wildcard `*`).
 */
function kojaqom_jwt_match_allowed_origin( string $origin ): string {
	$origin = rtrim( trim( $origin ), '/' );
	if ( '' === $origin ) {
		return '';
	}
	$settings = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	$raw_list = (string) ( $settings['jwt_cors_origins'] ?? '' );
	if ( '' === trim( $raw_list ) ) {
		return '';
	}
	$lines = preg_split( '/[\r\n,]+/', $raw_list );
	foreach ( (array) $lines as $allowed ) {
		$allowed = rtrim( trim( (string) $allowed ), '/' );
		if ( '' !== $allowed && '*' !== $allowed && hash_equals( $allowed, $origin ) ) {
			return $allowed;
		}
	}
	return '';
}

/**
 * Handle CORS preflight OPTIONS requests early for KojaQom / JWT REST API routes on allowlisted origins.
 */
add_action(
	'init',
	static function (): void {
		$method = strtoupper( (string) ( $_SERVER['REQUEST_METHOD'] ?? '' ) );
		if ( 'OPTIONS' !== $method ) {
			return;
		}
		$uri = (string) ( $_SERVER['REQUEST_URI'] ?? '' );
		if ( false === strpos( $uri, '/jwt-auth/v1/' ) && false === strpos( $uri, '/kojaqom/v1/' ) ) {
			return;
		}
		$origin  = isset( $_SERVER['HTTP_ORIGIN'] ) ? (string) $_SERVER['HTTP_ORIGIN'] : '';
		$matched = kojaqom_jwt_match_allowed_origin( $origin );
		if ( '' === $matched ) {
			return;
		}
		if ( ! headers_sent() ) {
			status_header( 204 );
			header( 'Access-Control-Allow-Origin: ' . $matched );
			header( 'Vary: Origin', false );
			header( 'Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS' );
			header( 'Access-Control-Allow-Headers: Authorization, Content-Type, X-WP-Nonce, Idempotency-Key' );
			header( 'Access-Control-Max-Age: 600' );
		}
		exit;
	},
	1
);

/**
 * Emit strict allowlisted CORS headers and anti-caching headers on sensitive auth/JWT/account REST endpoints.
 * Never emits wildcard `*` on authenticated REST endpoints.
 */
add_filter(
	'rest_pre_serve_request',
	static function ( $served, $result = null, $request = null ) {
		if ( headers_sent() ) {
			return $served;
		}

		// Prevent browsers, proxies, and CDNs from caching tokens, OTP/login responses, or private account data.
		$route = ( $request instanceof WP_REST_Request && method_exists( $request, 'get_route' ) )
			? (string) $request->get_route()
			: '';
		if ( '' !== $route && preg_match( '#^/(?:jwt-auth/v1/|kojaqom/v1/(?:jwt|auth|account)/)#', $route ) ) {
			header( 'Cache-Control: no-store, no-cache, must-revalidate, max-age=0' );
			header( 'Pragma: no-cache' );
		}

		$origin  = isset( $_SERVER['HTTP_ORIGIN'] ) ? (string) $_SERVER['HTTP_ORIGIN'] : '';
		$matched = '' !== $origin ? kojaqom_jwt_match_allowed_origin( $origin ) : '';
		if ( '' !== $matched ) {
			header( 'Access-Control-Allow-Origin: ' . $matched );
			header( 'Vary: Origin', false );
			header( 'Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS' );
			header( 'Access-Control-Allow-Headers: Authorization, Content-Type, X-WP-Nonce, Idempotency-Key' );
			header( 'Access-Control-Max-Age: 600' );
			if ( 'OPTIONS' === strtoupper( (string) ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) ) {
				status_header( 204 );
				return true;
			}
		}

		return $served;
	},
	15,
	3
);

/**
 * Register standard WordPress `jwt-auth/v1` and `kojaqom/v1/jwt/*` REST routes.
 */
add_action(
	'rest_api_init',
	static function (): void {
		// Standard WordPress JWT Authentication endpoints (compatible with WP JWT Auth clients).
		register_rest_route(
			'jwt-auth/v1',
			'/token',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_jwt_issue_token',
				'permission_callback' => '__return_true',
			)
		);
		register_rest_route(
			'jwt-auth/v1',
			'/token/validate',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_jwt_validate_token',
				'permission_callback' => '__return_true',
			)
		);

		// KojaQom native JWT namespace (aliases + refresh, revoke, and profile inspection).
		register_rest_route(
			'kojaqom/v1',
			'/jwt/token',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_jwt_issue_token',
				'permission_callback' => '__return_true',
			)
		);
		register_rest_route(
			'kojaqom/v1',
			'/jwt/validate',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_jwt_validate_token',
				'permission_callback' => '__return_true',
			)
		);
		register_rest_route(
			'kojaqom/v1',
			'/jwt/refresh',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_jwt_refresh_token',
				'permission_callback' => '__return_true',
			)
		);
		register_rest_route(
			'kojaqom/v1',
			'/jwt/revoke',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_jwt_revoke_token',
				'permission_callback' => 'is_user_logged_in',
			)
		);
		register_rest_route(
			'kojaqom/v1',
			'/jwt/me',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'kojaqom_rest_jwt_me',
				'permission_callback' => 'is_user_logged_in',
			)
		);
	}
);

/**
 * POST /wp-json/jwt-auth/v1/token & /wp-json/kojaqom/v1/jwt/token
 * Authenticates username/email + password and returns signed Access + Refresh JWT tokens.
 */
function kojaqom_rest_jwt_issue_token( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_jwt_is_enabled() ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_disabled', 'message' => 'احراز هویت JWT غیرفعال است.' ), 403 );
	}
	if ( function_exists( 'kojaqom_check_rate_limit' ) && ! kojaqom_check_rate_limit( 'jwt_token', 10, 600 ) ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_rate_limited', 'message' => 'تعداد درخواست‌های دریافت توکن بیش از حد مجاز است. لطفاً ۱۰ دقیقه دیگر تلاش کنید.' ), 429 );
	}

	$username = mb_substr( sanitize_text_field( (string) $request->get_param( 'username' ) ), 0, 120 );
	$password = (string) $request->get_param( 'password' );

	if ( '' === $username || '' === $password ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_missing_credentials', 'message' => 'نام کاربری و رمز عبور الزامی است.' ), 400 );
	}
	if ( function_exists( 'kojaqom_check_rate_limit' ) && ! kojaqom_check_rate_limit( 'jwt_u_' . md5( strtolower( $username ) ), 8, 900 ) ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_rate_limited', 'message' => 'تعداد تلاش‌های ورود برای این حساب بیش از حد مجاز است. لطفاً ۱۵ دقیقه دیگر تلاش کنید.' ), 429 );
	}

	// Enforce existing WordPress password brute-force lockout if active.
	if ( function_exists( 'kojaqom_login_fail_key' ) && (int) get_transient( kojaqom_login_fail_key( $username ) ) >= 8 ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_rate_limited', 'message' => 'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً ۱۵ دقیقه دیگر مجدداً تلاش کنید.' ), 429 );
	}

	$user = function_exists( 'wp_authenticate' ) ? wp_authenticate( $username, $password ) : new WP_Error( 'auth_unavailable', 'Authenticate unavailable' );
	if ( is_wp_error( $user ) || ! ( $user instanceof WP_User ) ) {
		do_action( 'wp_login_failed', $username );
		return new WP_REST_Response(
			array(
				'code'    => 'jwt_auth_invalid_credentials',
				'message' => 'نام کاربری یا رمز عبور نادرست است.',
			),
			401
		);
	}

	if ( function_exists( 'kojaqom_login_fail_key' ) ) {
		delete_transient( kojaqom_login_fail_key( $username ) );
	}

	$pair = kojaqom_jwt_issue_token_pair( $user );

	if ( function_exists( 'kojaqom_log_system_event' ) ) {
		kojaqom_log_system_event(
			array(
				'log_type'  => 'audit',
				'event_key' => 'jwt.token_issued',
				'status'    => 'ok',
				'actor_id'  => (int) $user->ID,
				'recipient' => (string) $user->user_login,
				'summary'   => 'صدور موفق توکن دسترسی JWT برای WP REST API.',
			)
		);
	}

	return new WP_REST_Response( $pair, 200 );
}

/**
 * POST /wp-json/jwt-auth/v1/token/validate & /wp-json/kojaqom/v1/jwt/validate
 */
function kojaqom_rest_jwt_validate_token( WP_REST_Request $request ): WP_REST_Response {
	if ( function_exists( 'kojaqom_check_rate_limit' ) && ! kojaqom_check_rate_limit( 'jwt_validate', 60, 300 ) ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_rate_limited', 'message' => 'تعداد درخواست‌های اعتبارسنجی بیش از حد مجاز است.' ), 429 );
	}

	$token = kojaqom_jwt_get_bearer_from_request( $request );
	if ( '' === $token ) {
		$token = trim( (string) $request->get_param( 'token' ) );
	}
	if ( '' === $token ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_no_auth_header', 'message' => 'هدر Authorization: Bearer ارسال نشده است.' ), 401 );
	}

	$decoded = kojaqom_jwt_decode( $token, 'access' );
	if ( is_wp_error( $decoded ) ) {
		return new WP_REST_Response(
			array(
				'code'    => $decoded->get_error_code(),
				'message' => $decoded->get_error_message(),
			),
			401
		);
	}

	return new WP_REST_Response(
		array(
			'code' => 'jwt_auth_valid_token',
			'data' => array(
				'status'  => 200,
				'user_id' => (int) ( $decoded['data']['user']['id'] ?? $decoded['sub'] ?? 0 ),
				'iat'     => (int) ( $decoded['iat'] ?? 0 ),
				'exp'     => (int) ( $decoded['exp'] ?? 0 ),
			),
		),
		200
	);
}

/**
 * POST /wp-json/kojaqom/v1/jwt/refresh
 * Single-use rotating Refresh Token exchange.
 */
function kojaqom_rest_jwt_refresh_token( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_jwt_is_enabled() ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_disabled', 'message' => 'احراز هویت JWT غیرفعال است.' ), 403 );
	}
	if ( function_exists( 'kojaqom_check_rate_limit' ) && ! kojaqom_check_rate_limit( 'jwt_refresh', 20, 600 ) ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_rate_limited', 'message' => 'تعداد درخواست‌های تمدید توکن بیش از حد مجاز است.' ), 429 );
	}

	$refresh_token = trim( (string) $request->get_param( 'refresh_token' ) );
	if ( '' === $refresh_token ) {
		$refresh_token = kojaqom_jwt_get_bearer_from_request( $request );
	}
	if ( '' === $refresh_token ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_missing_refresh', 'message' => 'توکن تمدید (refresh_token) الزامی است.' ), 400 );
	}

	$decoded = kojaqom_jwt_decode( $refresh_token, 'refresh' );
	if ( is_wp_error( $decoded ) ) {
		return new WP_REST_Response(
			array(
				'code'    => $decoded->get_error_code(),
				'message' => $decoded->get_error_message(),
			),
			401
		);
	}

	$user_id  = (int) ( $decoded['data']['user']['id'] ?? $decoded['sub'] ?? 0 );
	$jti      = (string) ( $decoded['jti'] ?? '' );
	$jti_hash = hash( 'sha256', $jti );
	$stored   = get_user_meta( $user_id, 'kojaqom_jwt_refresh_tokens', true );
	$list     = is_array( $stored ) ? $stored : array();

	if ( '' === $jti || ! isset( $list[ $jti_hash ] ) ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_revoked_refresh', 'message' => 'توکن تمدید قبلاً مصرف یا لغو شده است.' ), 401 );
	}

	// Single-use rotation: consume old refresh JTI immediately before issuing a fresh pair.
	unset( $list[ $jti_hash ] );
	update_user_meta( $user_id, 'kojaqom_jwt_refresh_tokens', $list );
	$ttl = max( 60, (int) ( $decoded['exp'] ?? time() ) - time() );
	set_transient( 'kq_jwt_rev_' . md5( $jti ), 1, $ttl );

	$user = get_userdata( $user_id );
	if ( ! ( $user instanceof WP_User ) ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_user_not_found', 'message' => 'حساب کاربری یافت نشد.' ), 401 );
	}

	return new WP_REST_Response( kojaqom_jwt_issue_token_pair( $user ), 200 );
}

/**
 * POST /wp-json/kojaqom/v1/jwt/revoke
 * Revokes the active Bearer token (and optional refresh_token) or all tokens for the user (`revoke_all=true`).
 */
function kojaqom_rest_jwt_revoke_token( WP_REST_Request $request ): WP_REST_Response {
	if ( ! is_user_logged_in() ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_unauthorized', 'message' => 'ابتدا وارد حساب کاربری شوید.' ), 401 );
	}
	$uid = get_current_user_id();
	if ( function_exists( 'kojaqom_check_rate_limit' ) && ! kojaqom_check_rate_limit( 'jwt_revoke_' . $uid, 20, 600 ) ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_rate_limited', 'message' => 'تعداد درخواست‌ها بیش از حد مجاز است.' ), 429 );
	}

	$revoke_all = ! empty( $request->get_param( 'revoke_all' ) );
	if ( $revoke_all ) {
		kojaqom_jwt_bump_user_version( $uid );
		return new WP_REST_Response(
			array(
				'ok'      => true,
				'message' => 'تمام نشست‌ها و توکن‌های JWT این حساب کاربری باطل شدند.',
			),
			200
		);
	}

	$token = kojaqom_jwt_get_bearer_from_request( $request );
	if ( '' !== $token ) {
		$decoded = kojaqom_jwt_decode( $token, 'access' );
		if ( ! is_wp_error( $decoded ) && ! empty( $decoded['jti'] ) ) {
			$ttl = max( 60, (int) ( $decoded['exp'] ?? time() ) - time() );
			set_transient( 'kq_jwt_rev_' . md5( (string) $decoded['jti'] ), 1, $ttl );
		}
	}

	$refresh_token = trim( (string) $request->get_param( 'refresh_token' ) );
	if ( '' !== $refresh_token ) {
		$r_dec = kojaqom_jwt_decode( $refresh_token, 'refresh' );
		if ( ! is_wp_error( $r_dec ) && (int) ( $r_dec['sub'] ?? 0 ) === $uid && ! empty( $r_dec['jti'] ) ) {
			$jti_hash = hash( 'sha256', (string) $r_dec['jti'] );
			$stored   = get_user_meta( $uid, 'kojaqom_jwt_refresh_tokens', true );
			if ( is_array( $stored ) && isset( $stored[ $jti_hash ] ) ) {
				unset( $stored[ $jti_hash ] );
				update_user_meta( $uid, 'kojaqom_jwt_refresh_tokens', $stored );
			}
			$ttl = max( 60, (int) ( $r_dec['exp'] ?? time() ) - time() );
			set_transient( 'kq_jwt_rev_' . md5( (string) $r_dec['jti'] ), 1, $ttl );
		}
	}

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'message' => 'توکن فعلی با موفقیت لغو شد.',
		),
		200
	);
}

/**
 * GET /wp-json/kojaqom/v1/jwt/me
 * Returns authenticated user profile and business owner context via JWT Bearer or WP session.
 */
function kojaqom_rest_jwt_me( WP_REST_Request $request ): WP_REST_Response {
	if ( ! is_user_logged_in() ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_unauthorized', 'message' => 'ابتدا وارد حساب کاربری شوید.' ), 401 );
	}
	$uid  = get_current_user_id();
	$user = get_userdata( $uid );
	if ( ! ( $user instanceof WP_User ) ) {
		return new WP_REST_Response( array( 'code' => 'jwt_auth_user_not_found', 'message' => 'حساب کاربری یافت نشد.' ), 404 );
	}

	$owner      = function_exists( 'kojaqom_get_owner_by_wp_user' ) ? kojaqom_get_owner_by_wp_user( $uid ) : null;
	$owner_info = null;
	if ( $owner ) {
		$owner_info = array(
			'owner_id'       => (int) $owner->id,
			'name'           => (string) $owner->name,
			'plan_type'      => (string) $owner->plan_type,
			'plan_expires_at'=> (string) ( $owner->plan_expires_at ?? '' ),
			'verified'       => ! empty( $owner->verified ),
			'portal_active'  => function_exists( 'kojaqom_is_owner_portal_active' ) ? kojaqom_is_owner_portal_active( $owner ) : ! empty( $owner->portal_enabled ),
			'is_blocked'     => function_exists( 'kojaqom_is_owner_blocked' ) && kojaqom_is_owner_blocked( $owner ),
		);
	}

	return new WP_REST_Response(
		array(
			'ok'           => true,
			'user_id'      => $uid,
			'user_login'   => (string) $user->user_login,
			'display_name' => (string) $user->display_name,
			'email'        => (string) $user->user_email,
			'mobile'       => (string) get_user_meta( $uid, 'kojaqom_mobile', true ),
			'roles'        => array_values( (array) $user->roles ),
			'owner'        => $owner_info,
		),
		200
	);
}
