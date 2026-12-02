<?php
/**
 * KojaQom Offline Province Map Manager, Dual Engine Config & Non-Destructive Tile Pack Updater.
 *
 * Architecture guarantees:
 * 1. Every Place, Event, and Branch stores standard WGS84 coordinates (lat, lng).
 * 2. Both the Bundled Leaflet Engine and the Native Offline Tile Engine (zero Leaflet dependency)
 *    project markers using standard Web Mercator (EPSG:3857) XYZ tiles.
 * 3. Switching map engines, switching tile sources, or updating offline map packs NEVER shifts,
 *    modifies, or breaks any saved marker/pin on any page.
 * 4. Map pack updates write into an isolated staging directory (`v-YYYYMMDD-HHMMSS`) and switch
 *    atomically only once complete, with 1-click rollback to any previous version.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Return Qom Province & surrounding cities coverage presets (WGS84 bounding boxes).
 *
 * @return array<string, array<string, mixed>>
 */
function kojaqom_get_qom_map_presets(): array {
	return array(
		'qom_city'     => array(
			'label'   => 'شهر قم، پردیسان و جمکران (سبک و سریع)',
			'south'   => 34.5300,
			'north'   => 34.7300,
			'west'    => 50.7300,
			'east'    => 50.9900,
			'center'  => array( 34.6416, 50.8789 ),
			'rec_min' => 11,
			'rec_max' => 15,
		),
		'qom_province' => array(
			'label'   => 'کل استان قم (قم، جعفریه، کهک، دستجرد، سلفچگان، قنوات، پردیسان)',
			'south'   => 34.1400,
			'north'   => 35.0600,
			'west'    => 50.0800,
			'east'    => 51.5600,
			'center'  => array( 34.6416, 50.8789 ),
			'rec_min' => 9,
			'rec_max' => 14,
		),
		'qom_region'   => array(
			'label'   => 'استان قم و شهرهای اطراف (ساوه، کاشان، دلیجان، آشتیان، ورامین، تفرش)',
			'south'   => 33.8000,
			'north'   => 35.3000,
			'west'    => 49.8500,
			'east'    => 52.0000,
			'center'  => array( 34.6416, 50.8789 ),
			'rec_min' => 8,
			'rec_max' => 13,
		),
	);
}

/**
 * Default map system settings.
 *
 * @return array<string, mixed>
 */
function kojaqom_get_default_map_settings(): array {
	return array(
		'engine'              => 'leaflet',       // 'leaflet' | 'native_offline'
		'source'              => 'leaflet_osm',   // 'leaflet_osm' | 'offline_local' | 'offline_hybrid' | 'custom_xyz'
		'custom_tile_url'     => '',
		'custom_attribution'  => '© KojaQom Offline Map / OpenStreetMap',
		'active_pack'         => '',
		'map_version'         => '1',
		'region_preset'       => 'qom_province',
		'min_zoom'            => 8,
		'max_zoom'            => 18,
		'default_zoom'        => 13,
		'restrict_bounds'     => 0,
		'fallback_online_url' => 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
		'tile_ext'            => 'png',
	);
}

/**
 * Return merged & validated map system settings.
 *
 * @return array<string, mixed>
 */
function kojaqom_get_map_settings(): array {
	$defaults = kojaqom_get_default_map_settings();
	$saved    = function_exists( 'get_option' ) ? get_option( 'kojaqom_map_settings', array() ) : array();
	if ( ! is_array( $saved ) ) {
		$saved = array();
	}
	return array_merge( $defaults, $saved );
}

/**
 * Validate whether a remote tile URL template is safe against SSRF.
 * Only allows public HTTPS tile templates containing {z}, {x}, {y} and rejects localhost/private IPs.
 */
function kojaqom_is_safe_tile_template_url( string $template, bool $allow_empty = true ): bool {
	$template = trim( $template );
	if ( '' === $template ) {
		return $allow_empty;
	}
	if ( false === strpos( $template, '{z}' ) || false === strpos( $template, '{x}' ) || false === strpos( $template, '{y}' ) ) {
		return false;
	}
	$probe = str_replace( array( '{s}', '{z}', '{x}', '{y}' ), array( 'a', '12', '2625', '1635' ), $template );
	$parts = function_exists( 'wp_parse_url' ) ? wp_parse_url( $probe ) : parse_url( $probe );
	if ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] ) ) {
		return false;
	}
	if ( 'https' !== strtolower( (string) $parts['scheme'] ) ) {
		return false;
	}
	$host = strtolower( (string) $parts['host'] );
	if ( in_array( $host, array( 'localhost', '127.0.0.1', '::1', '0.0.0.0' ), true ) || preg_match( '/\.(local|internal|localhost)$/', $host ) ) {
		return false;
	}
	if ( filter_var( $host, FILTER_VALIDATE_IP ) ) {
		if ( false === filter_var( $host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE ) ) {
			return false;
		}
	}
	if ( function_exists( 'wp_http_validate_url' ) && ! wp_http_validate_url( $probe ) ) {
		return false;
	}
	return true;
}

/**
 * Sanitize and validate map system settings submitted by Admin.
 *
 * @param array<string, mixed> $raw Incoming POST/settings array.
 * @return array<string, mixed>
 */
function kojaqom_sanitize_map_settings( array $raw ): array {
	$current = kojaqom_get_map_settings();
	$presets = kojaqom_get_qom_map_presets();

	$engine = sanitize_key( (string) ( $raw['engine'] ?? $current['engine'] ) );
	if ( ! in_array( $engine, array( 'leaflet', 'native_offline' ), true ) ) {
		$engine = 'leaflet';
	}

	$source = sanitize_key( (string) ( $raw['source'] ?? $current['source'] ) );
	if ( ! in_array( $source, array( 'leaflet_osm', 'offline_local', 'offline_hybrid', 'custom_xyz' ), true ) ) {
		$source = 'leaflet_osm';
	}

	$region = sanitize_key( (string) ( $raw['region_preset'] ?? $current['region_preset'] ) );
	if ( ! isset( $presets[ $region ] ) ) {
		$region = 'qom_province';
	}

	$tile_ext = sanitize_key( (string) ( $raw['tile_ext'] ?? $current['tile_ext'] ) );
	if ( ! in_array( $tile_ext, array( 'png', 'jpg', 'jpeg', 'webp' ), true ) ) {
		$tile_ext = 'png';
	}

	$custom_url = trim( sanitize_text_field( (string) ( $raw['custom_tile_url'] ?? $current['custom_tile_url'] ) ) );
	if ( '' !== $custom_url && ! kojaqom_is_safe_tile_template_url( $custom_url, false ) ) {
		$custom_url = (string) $current['custom_tile_url'];
	}

	$fallback_url = trim( sanitize_text_field( (string) ( $raw['fallback_online_url'] ?? $current['fallback_online_url'] ) ) );
	if ( '' === $fallback_url || ! kojaqom_is_safe_tile_template_url( $fallback_url, false ) ) {
		$fallback_url = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
	}

	$min_z     = max( 5, min( 16, (int) ( $raw['min_zoom'] ?? $current['min_zoom'] ) ) );
	$max_z     = max( $min_z, min( 19, (int) ( $raw['max_zoom'] ?? $current['max_zoom'] ) ) );
	$default_z = max( $min_z, min( $max_z, (int) ( $raw['default_zoom'] ?? $current['default_zoom'] ) ) );

	$active_pack = sanitize_file_name( (string) ( $raw['active_pack'] ?? $current['active_pack'] ) );
	if ( '' !== $active_pack && ! preg_match( '/^[a-zA-Z0-9._-]{2,64}$/', $active_pack ) ) {
		$active_pack = (string) $current['active_pack'];
	}

	$ver = preg_replace( '/[^a-zA-Z0-9._-]/', '', (string) ( $raw['map_version'] ?? $current['map_version'] ) );
	if ( '' === $ver ) {
		$ver = '1';
	}

	return array(
		'engine'              => $engine,
		'source'              => $source,
		'custom_tile_url'     => $custom_url,
		'custom_attribution'  => sanitize_text_field( (string) ( $raw['custom_attribution'] ?? $current['custom_attribution'] ) ),
		'active_pack'         => $active_pack,
		'map_version'         => $ver,
		'region_preset'       => $region,
		'min_zoom'            => $min_z,
		'max_zoom'            => $max_z,
		'default_zoom'        => $default_z,
		'restrict_bounds'     => ! empty( $raw['restrict_bounds'] ) ? 1 : 0,
		'fallback_online_url' => $fallback_url,
		'tile_ext'            => $tile_ext,
	);
}

/**
 * Return filesystem path & public URL of the self-hosted offline maps base directory.
 *
 * @return array{dir:string, url:string, import_dir:string}
 */
function kojaqom_get_offline_maps_paths(): array {
	if ( function_exists( 'wp_upload_dir' ) ) {
		$up   = wp_upload_dir();
		$base = rtrim( (string) $up['basedir'], '/\\' ) . '/kojaqom-maps';
		$url  = rtrim( (string) $up['baseurl'], '/' ) . '/kojaqom-maps';
	} else {
		$base = sys_get_temp_dir() . '/kojaqom-maps';
		$url  = '/wp-content/uploads/kojaqom-maps';
	}

	return array(
		'dir'        => $base,
		'url'        => $url,
		'import_dir' => $base . '/import',
	);
}

/**
 * Ensure offline maps directories exist with hardening index.php & .htaccess files.
 */
function kojaqom_ensure_offline_maps_dirs(): array {
	$paths = kojaqom_get_offline_maps_paths();
	foreach ( array( $paths['dir'], $paths['import_dir'] ) as $dir ) {
		if ( ! is_dir( $dir ) && function_exists( 'wp_mkdir_p' ) ) {
			wp_mkdir_p( $dir );
		} elseif ( ! is_dir( $dir ) ) {
			@mkdir( $dir, 0755, true );
		}
		if ( is_dir( $dir ) && ! file_exists( $dir . '/index.php' ) ) {
			@file_put_contents( $dir . '/index.php', "<?php\n// Silence is golden.\n" );
		}
	}
	// Prevent PHP execution inside uploaded/extracted tile folders while allowing image tile delivery.
	$ht = $paths['dir'] . '/.htaccess';
	if ( is_dir( $paths['dir'] ) && ! file_exists( $ht ) ) {
		$rules = "<FilesMatch \"\\.(php|phtml|phar|sh|cgi|pl)$\">\n\tRequire all denied\n</FilesMatch>\nOptions -Indexes\n";
		@file_put_contents( $ht, $rules );
	}
	return $paths;
}

/**
 * Convert WGS84 lat/lng to Web Mercator XYZ tile coordinates (EPSG:3857).
 *
 * @return array{x:int, y:int}
 */
function kojaqom_latlng_to_tile_xy( float $lat, float $lng, int $z ): array {
	$z     = max( 0, min( 19, $z ) );
	$lat   = max( -85.05112878, min( 85.05112878, $lat ) );
	$n     = (float) ( 1 << $z );
	$x     = (int) floor( ( ( $lng + 180.0 ) / 360.0 ) * $n );
	$rad   = deg2rad( $lat );
	$y     = (int) floor( ( 1.0 - log( tan( $rad ) + ( 1.0 / cos( $rad ) ) ) / M_PI ) / 2.0 * $n );
	$max_i = ( 1 << $z ) - 1;
	return array(
		'x' => max( 0, min( $max_i, $x ) ),
		'y' => max( 0, min( $max_i, $y ) ),
	);
}

/**
 * Calculate tile inventory & estimated disk size for a Qom preset and zoom range.
 *
 * @return array{preset:string, min_zoom:int, max_zoom:int, total_tiles:int, est_mb:float, capped:bool, max_allowed:int, tiles:array<int, array{z:int,x:int,y:int}>}
 */
function kojaqom_enumerate_preset_tiles( string $preset_key, int $min_zoom, int $max_zoom, bool $include_list = true, int $max_allowed = 4500 ): array {
	$presets = kojaqom_get_qom_map_presets();
	if ( ! isset( $presets[ $preset_key ] ) ) {
		$preset_key = 'qom_province';
	}
	$p     = $presets[ $preset_key ];
	$min_z = max( 6, min( 16, $min_zoom ) );
	$max_z = max( $min_z, min( 16, $max_zoom ) );

	$total  = 0;
	$tiles  = array();
	$capped = false;

	for ( $z = $min_z; $z <= $max_z; $z++ ) {
		$nw = kojaqom_latlng_to_tile_xy( (float) $p['north'], (float) $p['west'], $z );
		$se = kojaqom_latlng_to_tile_xy( (float) $p['south'], (float) $p['east'], $z );
		$x0 = min( $nw['x'], $se['x'] );
		$x1 = max( $nw['x'], $se['x'] );
		$y0 = min( $nw['y'], $se['y'] );
		$y1 = max( $nw['y'], $se['y'] );

		$layer_count = ( $x1 - $x0 + 1 ) * ( $y1 - $y0 + 1 );
		$total      += $layer_count;

		if ( $include_list && ! $capped ) {
			for ( $x = $x0; $x <= $x1; $x++ ) {
				for ( $y = $y0; $y <= $y1; $y++ ) {
					if ( count( $tiles ) >= $max_allowed ) {
						$capped = true;
						break 2;
					}
					$tiles[] = array( 'z' => $z, 'x' => $x, 'y' => $y );
				}
			}
		}
	}

	if ( $total > $max_allowed ) {
		$capped = true;
	}

	return array(
		'preset'      => $preset_key,
		'min_zoom'    => $min_z,
		'max_zoom'    => $max_z,
		'total_tiles' => $total,
		'est_mb'      => round( ( $total * 18 ) / 1024, 2 ), // ~18 KB avg per OSM PNG tile.
		'capped'      => $capped,
		'max_allowed' => $max_allowed,
		'tiles'       => $tiles,
	);
}

/**
 * List installed offline map packs inside `wp-content/uploads/kojaqom-maps/`.
 *
 * @return array<int, array<string, mixed>>
 */
function kojaqom_list_offline_map_packs(): array {
	$paths = kojaqom_get_offline_maps_paths();
	$cfg   = kojaqom_get_map_settings();
	$base  = $paths['dir'];
	if ( ! is_dir( $base ) ) {
		return array();
	}

	$entries = @scandir( $base );
	if ( ! is_array( $entries ) ) {
		return array();
	}

	$packs = array();
	foreach ( $entries as $entry ) {
		if ( '.' === $entry || '..' === $entry || 'import' === $entry || 0 === strpos( $entry, '.' ) ) {
			continue;
		}
		if ( ! preg_match( '/^[a-zA-Z0-9._-]{2,64}$/', $entry ) ) {
			continue;
		}
		$pack_dir = $base . '/' . $entry;
		if ( ! is_dir( $pack_dir ) ) {
			continue;
		}

		$tile_count = 0;
		$size_bytes = 0;
		$zooms      = array();
		$ext_found  = 'png';

		$z_dirs = @scandir( $pack_dir );
		if ( is_array( $z_dirs ) ) {
			foreach ( $z_dirs as $zd ) {
				if ( ! ctype_digit( $zd ) ) {
					continue;
				}
				$z_path = $pack_dir . '/' . $zd;
				if ( ! is_dir( $z_path ) ) {
					continue;
				}
				$zooms[] = (int) $zd;
				$x_dirs  = @scandir( $z_path );
				if ( ! is_array( $x_dirs ) ) {
					continue;
				}
				foreach ( $x_dirs as $xd ) {
					if ( ! ctype_digit( $xd ) ) {
						continue;
					}
					$x_path = $z_path . '/' . $xd;
					if ( ! is_dir( $x_path ) ) {
						continue;
					}
					$files = @scandir( $x_path );
					if ( ! is_array( $files ) ) {
						continue;
					}
					foreach ( $files as $f ) {
						if ( preg_match( '/^\d+\.(png|jpg|jpeg|webp)$/i', $f, $em ) ) {
							++$tile_count;
							$ext_found   = strtolower( $em[1] );
							$size_bytes += (int) @filesize( $x_path . '/' . $f );
						}
					}
				}
			}
		}

		sort( $zooms, SORT_NUMERIC );
		$meta_file = $pack_dir . '/manifest.json';
		$manifest  = array();
		if ( is_readable( $meta_file ) ) {
			$decoded = json_decode( (string) @file_get_contents( $meta_file ), true );
			if ( is_array( $decoded ) ) {
				$manifest = $decoded;
			}
		}

		$packs[] = array(
			'id'         => $entry,
			'tile_count' => $tile_count,
			'size_mb'    => round( $size_bytes / ( 1024 * 1024 ), 2 ),
			'zooms'      => $zooms,
			'zoom_range' => ! empty( $zooms ) ? ( min( $zooms ) . ' تا ' . max( $zooms ) ) : '—',
			'tile_ext'   => $ext_found,
			'created_at' => (string) ( $manifest['created_at'] ?? gmdate( 'Y-m-d H:i:s', (int) @filemtime( $pack_dir ) ) ),
			'preset'     => (string) ( $manifest['preset'] ?? '' ),
			'is_active'  => ( $entry === (string) $cfg['active_pack'] ),
		);
	}

	usort(
		$packs,
		static function ( array $a, array $b ): int {
			return strcmp( (string) $b['id'], (string) $a['id'] );
		}
	);

	return $packs;
}

/**
 * List .zip files placed by the administrator in `wp-content/uploads/kojaqom-maps/import/` via cPanel File Manager.
 *
 * @return array<int, array{filename:string, size_mb:float}>
 */
function kojaqom_list_import_map_zips(): array {
	$paths = kojaqom_get_offline_maps_paths();
	if ( ! is_dir( $paths['import_dir'] ) ) {
		return array();
	}
	$files = @scandir( $paths['import_dir'] );
	if ( ! is_array( $files ) ) {
		return array();
	}
	$out = array();
	foreach ( $files as $f ) {
		if ( preg_match( '/^[a-zA-Z0-9._-]+\.zip$/i', $f ) ) {
			$full = $paths['import_dir'] . '/' . $f;
			if ( is_file( $full ) ) {
				$out[] = array(
					'filename' => $f,
					'size_mb'  => round( (int) @filesize( $full ) / ( 1024 * 1024 ), 2 ),
				);
			}
		}
	}
	return $out;
}

/**
 * Verify raw bytes look like a real PNG, JPEG, or WEBP tile image.
 */
function kojaqom_is_valid_tile_image_bytes( string $bytes ): bool {
	$len = strlen( $bytes );
	if ( $len < 32 || $len > 2 * 1024 * 1024 ) {
		return false;
	}
	// PNG magic header.
	if ( "\x89PNG\r\n\x1a\n" === substr( $bytes, 0, 8 ) ) {
		return true;
	}
	// JPEG magic header.
	if ( "\xFF\xD8\xFF" === substr( $bytes, 0, 3 ) ) {
		return true;
	}
	// WEBP RIFF header.
	if ( 'RIFF' === substr( $bytes, 0, 4 ) && 'WEBP' === substr( $bytes, 8, 4 ) ) {
		return true;
	}
	return false;
}

/**
 * Download a small batch of XYZ tiles into a staging offline map pack (safe for cPanel PHP timeouts).
 *
 * @param string                             $pack_id       Target staging folder name (`v-...`).
 * @param array<int, array{z:int,x:int,y:int}> $tiles       Batch of up to 15 tiles.
 * @param string                             $template_url  HTTPS tile URL template.
 * @param string                             $preset_key    Preset slug for manifest metadata.
 * @return array{ok:bool, saved:int, skipped:int, failed:int, error?:string}
 */
function kojaqom_download_offline_tile_batch( string $pack_id, array $tiles, string $template_url = '', string $preset_key = 'qom_province' ): array {
	$pack_id = sanitize_file_name( $pack_id );
	if ( ! preg_match( '/^v-[a-zA-Z0-9._-]{3,48}$/', $pack_id ) ) {
		return array( 'ok' => false, 'saved' => 0, 'skipped' => 0, 'failed' => 0, 'error' => 'شناسه نسخه بسته نقشه نامعتبر است.' );
	}

	if ( '' === $template_url ) {
		$template_url = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
	}
	if ( ! kojaqom_is_safe_tile_template_url( $template_url, false ) ) {
		return array( 'ok' => false, 'saved' => 0, 'skipped' => 0, 'failed' => 0, 'error' => 'نشانی سرور کاشی نقشه مجاز یا امن نیست (فقط HTTPS عمومی با الگوهای {z}/{x}/{y}).' );
	}

	$paths    = kojaqom_ensure_offline_maps_dirs();
	$pack_dir = $paths['dir'] . '/' . $pack_id;
	if ( ! is_dir( $pack_dir ) ) {
		if ( function_exists( 'wp_mkdir_p' ) ) {
			wp_mkdir_p( $pack_dir );
		} else {
			@mkdir( $pack_dir, 0755, true );
		}
	}

	$saved   = 0;
	$skipped = 0;
	$failed  = 0;
	$subs    = array( 'a', 'b', 'c' );
	$batch   = array_slice( $tiles, 0, 15 );

	foreach ( $batch as $idx => $tile ) {
		$z = isset( $tile['z'] ) ? (int) $tile['z'] : -1;
		$x = isset( $tile['x'] ) ? (int) $tile['x'] : -1;
		$y = isset( $tile['y'] ) ? (int) $tile['y'] : -1;
		if ( $z < 5 || $z > 18 || $x < 0 || $y < 0 ) {
			++$failed;
			continue;
		}
		$max_coord = ( 1 << $z ) - 1;
		if ( $x > $max_coord || $y > $max_coord ) {
			++$failed;
			continue;
		}

		$dest_dir  = $pack_dir . '/' . $z . '/' . $x;
		$dest_file = $dest_dir . '/' . $y . '.png';
		if ( is_file( $dest_file ) && @filesize( $dest_file ) > 64 ) {
			++$skipped;
			continue;
		}

		$url = str_replace(
			array( '{s}', '{z}', '{x}', '{y}' ),
			array( $subs[ $idx % 3 ], (string) $z, (string) $x, (string) $y ),
			$template_url
		);

		$resp = function_exists( 'wp_safe_remote_get' )
			? wp_safe_remote_get(
				$url,
				array(
					'timeout'    => 12,
					'user-agent' => 'KojaQom-OfflineMap-Updater/2.5 (+https://kojaqom.ir)',
					'headers'    => array( 'Accept' => 'image/png,image/webp,image/jpeg,*/*' ),
				)
			)
			: new WP_Error( 'http_unavailable', 'HTTP client unavailable' );

		if ( is_wp_error( $resp ) || 200 !== (int) wp_remote_retrieve_response_code( $resp ) ) {
			++$failed;
			continue;
		}

		$body = (string) wp_remote_retrieve_body( $resp );
		if ( ! kojaqom_is_valid_tile_image_bytes( $body ) ) {
			++$failed;
			continue;
		}

		if ( ! is_dir( $dest_dir ) ) {
			if ( function_exists( 'wp_mkdir_p' ) ) {
				wp_mkdir_p( $dest_dir );
			} else {
				@mkdir( $dest_dir, 0755, true );
			}
		}

		if ( false !== @file_put_contents( $dest_file, $body ) ) {
			++$saved;
		} else {
			++$failed;
		}
	}

	@file_put_contents(
		$pack_dir . '/manifest.json',
		wp_json_encode(
			array(
				'pack_id'    => $pack_id,
				'preset'     => sanitize_key( $preset_key ),
				'source_url' => $template_url,
				'created_at' => function_exists( 'current_time' ) ? current_time( 'mysql' ) : gmdate( 'Y-m-d H:i:s' ),
			)
		)
	);

	return array(
		'ok'      => true,
		'saved'   => $saved,
		'skipped' => $skipped,
		'failed'  => $failed,
	);
}

/**
 * Extract an uploaded or cPanel-imported offline map tile pack `.zip` with strict Zip-Slip & allowlist protection.
 *
 * Only extracts files matching `{z}/{x}/{y}.(png|jpg|jpeg|webp)` (with optional single top-level wrapper folder).
 *
 * @return array{ok:bool, pack_id:string, extracted:int, ignored:int, tile_ext:string, error?:string}
 */
function kojaqom_extract_offline_map_zip( string $zip_path, string $pack_id = '' ): array {
	if ( ! class_exists( 'ZipArchive' ) ) {
		return array( 'ok' => false, 'pack_id' => '', 'extracted' => 0, 'ignored' => 0, 'tile_ext' => 'png', 'error' => 'افزونه ZipArchive در PHP سرور شما فعال نیست.' );
	}
	if ( ! is_file( $zip_path ) || ! is_readable( $zip_path ) ) {
		return array( 'ok' => false, 'pack_id' => '', 'extracted' => 0, 'ignored' => 0, 'tile_ext' => 'png', 'error' => 'فایل فشرده بسته نقشه یافت نشد.' );
	}

	if ( '' === $pack_id ) {
		$pack_id = 'v-' . gmdate( 'Ymd-His' );
	}
	$pack_id = sanitize_file_name( $pack_id );
	if ( ! preg_match( '/^v-[a-zA-Z0-9._-]{3,48}$/', $pack_id ) ) {
		$pack_id = 'v-' . gmdate( 'Ymd-His' );
	}

	$paths    = kojaqom_ensure_offline_maps_dirs();
	$pack_dir = $paths['dir'] . '/' . $pack_id;
	if ( ! is_dir( $pack_dir ) ) {
		if ( function_exists( 'wp_mkdir_p' ) ) {
			wp_mkdir_p( $pack_dir );
		} else {
			@mkdir( $pack_dir, 0755, true );
		}
	}
	$real_pack = realpath( $pack_dir );
	if ( false === $real_pack ) {
		return array( 'ok' => false, 'pack_id' => '', 'extracted' => 0, 'ignored' => 0, 'tile_ext' => 'png', 'error' => 'امکان ایجاد پوشه مقصد نقشه آفلاین وجود ندارد.' );
	}

	$zip = new ZipArchive();
	if ( true !== $zip->open( $zip_path ) ) {
		return array( 'ok' => false, 'pack_id' => '', 'extracted' => 0, 'ignored' => 0, 'tile_ext' => 'png', 'error' => 'فایل ZIP معتبر نیست یا آسیب دیده است.' );
	}

	$max_files      = 25000;
	$max_total_size = 250 * 1024 * 1024; // 250 MB uncompressed guardrail.
	$extracted      = 0;
	$ignored        = 0;
	$total_bytes    = 0;
	$ext_found      = 'png';

	$num = min( $zip->numFiles, $max_files );
	for ( $i = 0; $i < $num; $i++ ) {
		$name = str_replace( '\\', '/', (string) $zip->getNameIndex( $i ) );
		if ( '' === $name || '/' === substr( $name, -1 ) || false !== strpos( $name, '..' ) || false !== strpos( $name, "\0" ) ) {
			++$ignored;
			continue;
		}
		$name = ltrim( $name, '/' );
		// Accept either `{z}/{x}/{y}.{ext}` OR `{wrapper}/{z}/{x}/{y}.{ext}`.
		if ( ! preg_match( '/^(?:[a-zA-Z0-9._-]+\/)?(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.(png|jpg|jpeg|webp)$/i', $name, $m ) ) {
			++$ignored;
			continue;
		}

		$z   = (int) $m[1];
		$x   = (int) $m[2];
		$y   = (int) $m[3];
		$ext = strtolower( $m[4] );
		if ( $z < 0 || $z > 19 ) {
			++$ignored;
			continue;
		}

		$stream = $zip->getStream( $zip->getNameIndex( $i ) );
		if ( ! is_resource( $stream ) ) {
			++$ignored;
			continue;
		}
		$bytes = '';
		while ( ! feof( $stream ) && strlen( $bytes ) <= 2 * 1024 * 1024 ) {
			$chunk = fread( $stream, 65536 );
			if ( false === $chunk ) {
				break;
			}
			$bytes .= $chunk;
		}
		fclose( $stream );

		if ( ! kojaqom_is_valid_tile_image_bytes( $bytes ) ) {
			++$ignored;
			continue;
		}
		$total_bytes += strlen( $bytes );
		if ( $total_bytes > $max_total_size ) {
			break;
		}

		$dest_dir = $real_pack . '/' . $z . '/' . $x;
		if ( ! is_dir( $dest_dir ) ) {
			if ( function_exists( 'wp_mkdir_p' ) ) {
				wp_mkdir_p( $dest_dir );
			} else {
				@mkdir( $dest_dir, 0755, true );
			}
		}
		$real_dest_dir = realpath( $dest_dir );
		if ( false === $real_dest_dir || 0 !== strpos( $real_dest_dir, $real_pack . DIRECTORY_SEPARATOR ) ) {
			++$ignored;
			continue;
		}

		if ( false !== @file_put_contents( $real_dest_dir . '/' . $y . '.' . $ext, $bytes ) ) {
			++$extracted;
			$ext_found = $ext;
		} else {
			++$ignored;
		}
	}
	$zip->close();

	if ( 0 === $extracted ) {
		kojaqom_rrmdir_safe( $real_pack, $paths['dir'] );
		return array( 'ok' => false, 'pack_id' => '', 'extracted' => 0, 'ignored' => $ignored, 'tile_ext' => 'png', 'error' => 'هیچ کاشی نقشه معتبری با ساختار استاندارد {z}/{x}/{y}.png داخل فایل ZIP یافت نشد.' );
	}

	@file_put_contents(
		$real_pack . '/manifest.json',
		wp_json_encode(
			array(
				'pack_id'    => $pack_id,
				'preset'     => 'zip_import',
				'tile_ext'   => $ext_found,
				'created_at' => function_exists( 'current_time' ) ? current_time( 'mysql' ) : gmdate( 'Y-m-d H:i:s' ),
			)
		)
	);

	return array(
		'ok'        => true,
		'pack_id'   => $pack_id,
		'extracted' => $extracted,
		'ignored'   => $ignored,
		'tile_ext'  => $ext_found,
	);
}

/**
 * Safely delete a directory only if it resides strictly inside `$base_dir`.
 */
function kojaqom_rrmdir_safe( string $target_dir, string $base_dir ): bool {
	$real_base   = realpath( $base_dir );
	$real_target = realpath( $target_dir );
	if ( false === $real_base || false === $real_target ) {
		return false;
	}
	if ( $real_target === $real_base || 0 !== strpos( $real_target, $real_base . DIRECTORY_SEPARATOR ) ) {
		return false;
	}
	$items = new RecursiveIteratorIterator(
		new RecursiveDirectoryIterator( $real_target, RecursiveDirectoryIterator::SKIP_DOTS ),
		RecursiveIteratorIterator::CHILD_FIRST
	);
	foreach ( $items as $item ) {
		if ( $item->isDir() ) {
			@rmdir( $item->getRealPath() );
		} else {
			@unlink( $item->getRealPath() );
		}
	}
	return @rmdir( $real_target );
}

/**
 * Atomically activate an installed offline map pack and bump cache-busting version.
 */
function kojaqom_activate_offline_map_pack( string $pack_id, string $switch_source = '' ): array {
	$pack_id = sanitize_file_name( $pack_id );
	if ( ! preg_match( '/^[a-zA-Z0-9._-]{2,64}$/', $pack_id ) ) {
		return array( 'ok' => false, 'error' => 'شناسه بسته نقشه نامعتبر است.' );
	}
	$packs = kojaqom_list_offline_map_packs();
	$found = null;
	foreach ( $packs as $p ) {
		if ( $p['id'] === $pack_id ) {
			$found = $p;
			break;
		}
	}
	if ( ! $found || (int) $found['tile_count'] <= 0 ) {
		return array( 'ok' => false, 'error' => 'بسته نقشه انتخاب‌شده یافت نشد یا خالی است.' );
	}

	$cfg                = kojaqom_get_map_settings();
	$cfg['active_pack'] = $pack_id;
	$cfg['tile_ext']    = (string) ( $found['tile_ext'] ?: 'png' );
	$cfg['map_version'] = (string) time();
	if ( in_array( $switch_source, array( 'offline_local', 'offline_hybrid' ), true ) ) {
		$cfg['source'] = $switch_source;
	}
	update_option( 'kojaqom_map_settings', $cfg );

	if ( function_exists( 'kojaqom_log_system_event' ) ) {
		kojaqom_log_system_event(
			array(
				'log_type'  => 'audit',
				'event_key' => 'maps.pack_activated',
				'status'    => 'ok',
				'ref_id'    => $pack_id,
				'summary'   => sprintf( 'فعال‌سازی نسخه نقشه آفلاین «%s» (%d کاشی، منبع: %s).', $pack_id, (int) $found['tile_count'], $cfg['source'] ),
			)
		);
	}

	return array(
		'ok'          => true,
		'pack_id'     => $pack_id,
		'map_version' => $cfg['map_version'],
		'source'      => $cfg['source'],
	);
}

/**
 * Delete a non-active offline map pack safely.
 */
function kojaqom_delete_offline_map_pack( string $pack_id ): array {
	$pack_id = sanitize_file_name( $pack_id );
	if ( ! preg_match( '/^[a-zA-Z0-9._-]{2,64}$/', $pack_id ) || 'import' === $pack_id ) {
		return array( 'ok' => false, 'error' => 'شناسه بسته نقشه نامعتبر است.' );
	}
	$cfg = kojaqom_get_map_settings();
	if ( $pack_id === (string) $cfg['active_pack'] ) {
		return array( 'ok' => false, 'error' => 'بسته نقشه فعال قابل حذف نیست؛ ابتدا نسخه دیگری را فعال کنید.' );
	}
	$paths = kojaqom_get_offline_maps_paths();
	$ok    = kojaqom_rrmdir_safe( $paths['dir'] . '/' . $pack_id, $paths['dir'] );
	return $ok
		? array( 'ok' => true )
		: array( 'ok' => false, 'error' => 'خطا در حذف پوشه نسخه نقشه.' );
}

/**
 * Build frontend + admin JS map configuration object (`kojaqomData.mapConfig`).
 *
 * @return array<string, mixed>
 */
function kojaqom_get_frontend_map_config(): array {
	$cfg     = kojaqom_get_map_settings();
	$presets = kojaqom_get_qom_map_presets();
	$preset  = $presets[ $cfg['region_preset'] ] ?? $presets['qom_province'];
	$paths   = kojaqom_get_offline_maps_paths();

	$ver          = rawurlencode( (string) ( $cfg['map_version'] ?: '1' ) );
	$ext          = sanitize_key( (string) ( $cfg['tile_ext'] ?: 'png' ) );
	$active_pack  = (string) $cfg['active_pack'];
	$has_pack     = '' !== $active_pack && is_dir( $paths['dir'] . '/' . $active_pack );
	$offline_tmpl = $has_pack
		? ( $paths['url'] . '/' . rawurlencode( $active_pack ) . '/{z}/{x}/{y}.' . $ext . '?v=' . $ver )
		: '';

	$fallback_url = (string) ( $cfg['fallback_online_url'] ?: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' );
	$osm_url      = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
	$custom_url   = (string) $cfg['custom_tile_url'];

	$primary_url  = $osm_url;
	$fallback_out = '';

	if ( 'offline_local' === $cfg['source'] ) {
		$primary_url  = '' !== $offline_tmpl ? $offline_tmpl : $fallback_url;
		$fallback_out = '';
	} elseif ( 'offline_hybrid' === $cfg['source'] ) {
		$primary_url  = '' !== $offline_tmpl ? $offline_tmpl : $fallback_url;
		$fallback_out = $fallback_url;
	} elseif ( 'custom_xyz' === $cfg['source'] && '' !== $custom_url ) {
		$primary_url  = $custom_url;
		$fallback_out = $fallback_url;
	} else {
		$primary_url  = $osm_url;
		$fallback_out = '';
	}

	return array(
		'engine'         => (string) $cfg['engine'],
		'source'         => (string) $cfg['source'],
		'tileUrl'        => $primary_url,
		'fallbackUrl'    => $fallback_out,
		'attribution'    => (string) ( $cfg['custom_attribution'] ?: '© KojaQom Map / OpenStreetMap' ),
		'activePack'     => $has_pack ? $active_pack : '',
		'hasOfflinePack' => $has_pack,
		'mapVersion'     => (string) $cfg['map_version'],
		'minZoom'        => (int) $cfg['min_zoom'],
		'maxZoom'        => (int) $cfg['max_zoom'],
		'defaultZoom'    => (int) $cfg['default_zoom'],
		'restrictBounds' => ! empty( $cfg['restrict_bounds'] ),
		'regionPreset'   => (string) $cfg['region_preset'],
		'bounds'         => array(
			'south' => (float) $preset['south'],
			'north' => (float) $preset['north'],
			'west'  => (float) $preset['west'],
			'east'  => (float) $preset['east'],
		),
	);
}
