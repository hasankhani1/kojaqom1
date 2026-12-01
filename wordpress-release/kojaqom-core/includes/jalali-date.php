<?php
/**
 * Zero-Dependency Persian (Jalali / Shamsi) Calendar Helper for KojaQom Core.
 *
 * Converts Gregorian dates / MySQL DATETIME strings into human-readable Jalali dates
 * (e.g., 1405/09/10 or ۱۰ آذر ۱۴۰۵) without requiring PHP intl or external libraries.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Convert a Gregorian date (Y, M, D) to Jalali (JY, JM, JD).
 *
 * Standard Kazimierz Borkowski algorithm (verified accurate for 1900–2100+).
 *
 * @return array{0:int, 1:int, 2:int} [jy, jm, jd]
 */
function kojaqom_gregorian_to_jalali( int $gy, int $gm, int $gd ): array {
	$g_d_m = array( 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334 );
	$gy2   = ( $gm > 2 ) ? ( $gy + 1 ) : $gy;
	$days  = 355666 + ( 365 * $gy ) + intdiv( $gy2 + 3, 4 ) - intdiv( $gy2 + 99, 100 ) + intdiv( $gy2 + 399, 400 ) + $gd + $g_d_m[ $gm - 1 ];
	$jy    = -1595 + ( 33 * intdiv( $days, 12053 ) );
	$days %= 12053;
	$jy   += 4 * intdiv( $days, 1461 );
	$days %= 1461;
	if ( $days > 365 ) {
		$jy   += intdiv( $days - 1, 365 );
		$days  = ( $days - 1 ) % 365;
	}
	if ( $days < 186 ) {
		$jm = 1 + intdiv( $days, 31 );
		$jd = 1 + ( $days % 31 );
	} else {
		$jm = 7 + intdiv( $days - 186, 30 );
		$jd = 1 + ( ( $days - 186 ) % 30 );
	}
	return array( $jy, $jm, $jd );
}

/**
 * Convert ASCII digits to Persian digits.
 */
function kojaqom_fa_digits( string $str ): string {
	return strtr(
		$str,
		array(
			'0' => '۰',
			'1' => '۱',
			'2' => '۲',
			'3' => '۳',
			'4' => '۴',
			'5' => '۵',
			'6' => '۶',
			'7' => '۷',
			'8' => '۸',
			'9' => '۹',
		)
	);
}

/**
 * Format a MySQL DATETIME or YYYY-MM-DD string as a Jalali Persian date.
 *
 * @param string $datetime   MySQL date/datetime string (or empty).
 * @param bool   $with_time  Include HH:MM time if present.
 * @param bool   $month_name Render month name (e.g., ۱۰ آذر ۱۴۰۵) instead of numeric (۱۴۰۵/۰۹/۱۰).
 */
function kojaqom_jdate( string $datetime, bool $with_time = false, bool $month_name = false ): string {
	$clean = trim( $datetime );
	if ( '' === $clean || '0000-00-00' === substr( $clean, 0, 10 ) ) {
		return '—';
	}

	if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?/', $clean, $m ) ) {
		return $clean;
	}

	$gy = (int) $m[1];
	$gm = (int) $m[2];
	$gd = (int) $m[3];
	if ( $gm < 1 || $gm > 12 || $gd < 1 || $gd > 31 ) {
		return $clean;
	}

	list( $jy, $jm, $jd ) = kojaqom_gregorian_to_jalali( $gy, $gm, $gd );

	$months = array(
		1  => 'فروردین',
		2  => 'اردیبهشت',
		3  => 'خرداد',
		4  => 'تیر',
		5  => 'مرداد',
		6  => 'شهریور',
		7  => 'مهر',
		8  => 'آبان',
		9  => 'آذر',
		10 => 'دی',
		11 => 'بهمن',
		12 => 'اسفند',
	);

	if ( $month_name ) {
		$out = sprintf( '%d %s %d', $jd, $months[ $jm ] ?? (string) $jm, $jy );
	} else {
		$out = sprintf( '%04d/%02d/%02d', $jy, $jm, $jd );
	}

	if ( $with_time && isset( $m[4], $m[5] ) ) {
		$out .= ' ' . $m[4] . ':' . $m[5];
	}

	return kojaqom_fa_digits( $out );
}
