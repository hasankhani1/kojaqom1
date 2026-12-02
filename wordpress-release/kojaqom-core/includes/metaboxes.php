<?php
/**
 * Metaboxes for `kojaqom_place` and `kojaqom_event` (v2.0.0):
 * - Automatic Geo-Index synchronization (`kojaqom_place_geo`)
 * - Visual 7-day Working Hours table (شنبه تا جمعه)
 * - WordPress Media Multi-Image Gallery Picker (`_kojaqom_gallery_ids`)
 * - Interactive Self-Hosted Leaflet Map Pin Picker in WP-Admin
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Enqueue WP Media Picker and local Leaflet assets on Place/Event edit screens.
 */
add_action(
	'admin_enqueue_scripts',
	static function ( string $hook ): void {
		if ( ! in_array( $hook, array( 'post.php', 'post-new.php' ), true ) ) {
			return;
		}
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || ! in_array( $screen->post_type, array( 'kojaqom_place', 'kojaqom_event' ), true ) ) {
			return;
		}

		wp_enqueue_media();

		$leaflet_dir = get_template_directory() . '/assets/vendor/leaflet';
		$leaflet_uri = get_template_directory_uri() . '/assets/vendor/leaflet';
		if ( file_exists( $leaflet_dir . '/leaflet.js' ) ) {
			wp_enqueue_style( 'kojaqom-admin-leaflet', $leaflet_uri . '/leaflet.css', array(), '1.9.4' );
			wp_enqueue_script( 'kojaqom-admin-leaflet', $leaflet_uri . '/leaflet.js', array(), '1.9.4', true );
		}
	}
);

/**
 * Sync a place post's key attributes into `{prefix}kojaqom_place_geo` for fast spatial SQL queries.
 */
function kojaqom_sync_place_geo_row( int $post_id ): void {
	if ( 'kojaqom_place' !== get_post_type( $post_id ) ) {
		return;
	}

	global $wpdb;
	$t = kojaqom_get_tables();

	$lat       = (float) get_post_meta( $post_id, '_kojaqom_lat', true );
	$lng       = (float) get_post_meta( $post_id, '_kojaqom_lng', true );
	$lat       = $lat ?: 34.6416;
	$lng       = $lng ?: 50.8789;
	$ptype     = sanitize_key( (string) get_post_meta( $post_id, '_kojaqom_place_type', true ) ) ?: 'business';
	$price     = sanitize_key( (string) get_post_meta( $post_id, '_kojaqom_price_level', true ) ) ?: 'moderate';
	$rating    = (float) get_post_meta( $post_id, '_kojaqom_rating', true );
	$rating    = ( $rating >= 1.0 && $rating <= 5.0 ) ? $rating : 0.0;
	$featured  = (int) get_post_meta( $post_id, '_kojaqom_is_featured', true ) ? 1 : 0;
	$promoted  = (int) get_post_meta( $post_id, '_kojaqom_is_promoted', true ) ? 1 : 0;
	$promo_exp = sanitize_text_field( (string) get_post_meta( $post_id, '_kojaqom_promotion_expires_at', true ) );
	$promo_sql = preg_match( '/^\d{4}-\d{2}-\d{2}/', $promo_exp ) ? substr( $promo_exp, 0, 10 ) . ' 23:59:59' : null;

	$existing = $wpdb->get_var(
		$wpdb->prepare( "SELECT place_id FROM {$t['place_geo']} WHERE place_id = %d", $post_id )
	);

	if ( $existing ) {
		$wpdb->update(
			$t['place_geo'],
			array(
				'lat'                  => $lat,
				'lng'                  => $lng,
				'place_type'           => $ptype,
				'price_level'          => $price,
				'rating'               => $rating,
				'is_featured'          => $featured,
				'is_promoted'          => $promoted,
				'promotion_expires_at' => $promo_sql,
				'updated_at'           => current_time( 'mysql' ),
			),
			array( 'place_id' => $post_id ),
			array( '%f', '%f', '%s', '%s', '%f', '%d', '%d', '%s', '%s' ),
			array( '%d' )
		);
	} else {
		$wpdb->insert(
			$t['place_geo'],
			array(
				'place_id'             => $post_id,
				'lat'                  => $lat,
				'lng'                  => $lng,
				'place_type'           => $ptype,
				'price_level'          => $price,
				'rating'               => $rating,
				'is_featured'          => $featured,
				'is_promoted'          => $promoted,
				'promotion_expires_at' => $promo_sql,
				'updated_at'           => current_time( 'mysql' ),
			),
			array( '%d', '%f', '%f', '%s', '%s', '%f', '%d', '%d', '%s', '%s' )
		);
	}
}

/**
 * Register metaboxes.
 */
add_action(
	'add_meta_boxes',
	static function (): void {
		add_meta_box(
			'kojaqom_place_details',
			'اطلاعات اختصاصی، موقعیت نقشه، گالری و ساعات کاری مکان',
			'kojaqom_render_place_metabox',
			'kojaqom_place',
			'normal',
			'high'
		);

		add_meta_box(
			'kojaqom_event_details',
			'جزئیات برگزاری و موقعیت رویداد شهری قم',
			'kojaqom_render_event_metabox',
			'kojaqom_event',
			'normal',
			'high'
		);

		add_meta_box(
			'kojaqom_collection_details',
			'تنظیمات و انتخاب مکان‌های کالکشن موضوعی قم',
			'kojaqom_render_collection_metabox',
			'kojaqom_collection',
			'normal',
			'high'
		);
	}
);

/**
 * Render inline Leaflet pin-picker script shared by Place and Event metaboxes.
 */
function kojaqom_render_admin_map_picker_script( string $map_id, string $lat_id, string $lng_id ): void {
	$map_cfg = function_exists( 'kojaqom_get_frontend_map_config' )
		? kojaqom_get_frontend_map_config()
		: array(
			'tileUrl'        => 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
			'fallbackUrl'    => '',
			'attribution'    => '&copy; OpenStreetMap',
			'minZoom'        => 8,
			'maxZoom'        => 19,
			'defaultZoom'    => 14,
			'restrictBounds' => false,
			'bounds'         => array( 'south' => 34.14, 'north' => 35.06, 'west' => 50.08, 'east' => 51.56 ),
		);
	?>
	<script>
	(function () {
		document.addEventListener('DOMContentLoaded', function () {
			var mapEl = document.getElementById(<?php echo wp_json_encode( $map_id ); ?>);
			var latEl = document.getElementById(<?php echo wp_json_encode( $lat_id ); ?>);
			var lngEl = document.getElementById(<?php echo wp_json_encode( $lng_id ); ?>);
			var mcfg = <?php echo wp_json_encode( $map_cfg ); ?>;
			if (!mapEl || !latEl || !lngEl || typeof window.L === 'undefined') {
				return;
			}
			var initLat = parseFloat(latEl.value) || 34.6416;
			var initLng = parseFloat(lngEl.value) || 50.8789;
			var mapOpts = {
				minZoom: Number(mcfg.minZoom || 8),
				maxZoom: Number(mcfg.maxZoom || 19)
			};
			if (mcfg.restrictBounds && mcfg.bounds) {
				mapOpts.maxBounds = [[mcfg.bounds.south, mcfg.bounds.west], [mcfg.bounds.north, mcfg.bounds.east]];
			}
			var map = L.map(mapEl, mapOpts).setView([initLat, initLng], Math.max(mapOpts.minZoom, Math.min(mapOpts.maxZoom, 14)));
			var layer = L.tileLayer(mcfg.tileUrl || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
				minZoom: mapOpts.minZoom,
				maxZoom: mapOpts.maxZoom,
				attribution: mcfg.attribution || '&copy; OpenStreetMap'
			}).addTo(map);
			if (mcfg.fallbackUrl) {
				layer.on('tileerror', function (ev) {
					var tile = ev.tile;
					if (!tile || tile.dataset.kqFb) return;
					tile.dataset.kqFb = '1';
					var c = ev.coords;
					tile.src = String(mcfg.fallbackUrl)
						.replace('{s}', 'a')
						.replace('{z}', String(c.z))
						.replace('{x}', String(c.x))
						.replace('{y}', String(c.y));
				});
			}

			var marker = L.marker([initLat, initLng], { draggable: true }).addTo(map);
			function syncInputs(ll) {
				latEl.value = ll.lat.toFixed(6);
				lngEl.value = ll.lng.toFixed(6);
			}
			marker.on('dragend', function () { syncInputs(marker.getLatLng()); });
			map.on('click', function (e) {
				marker.setLatLng(e.latlng);
				syncInputs(e.latlng);
			});
			setTimeout(function () { map.invalidateSize(); }, 350);
		});
	})();
	</script>
	<?php
}

/**
 * Render Place Metabox HTML.
 */
function kojaqom_render_place_metabox( WP_Post $post ): void {
	wp_nonce_field( 'kojaqom_save_place_meta', 'kojaqom_place_meta_nonce' );

	$fields = array(
		'place_type'           => get_post_meta( $post->ID, '_kojaqom_place_type', true ) ?: 'business',
		'delivery_scope'       => get_post_meta( $post->ID, '_kojaqom_delivery_scope', true ) ?: '',
		'owner_id'             => get_post_meta( $post->ID, '_kojaqom_owner_id', true ),
		'brand_name'           => get_post_meta( $post->ID, '_kojaqom_brand_name', true ),
		'address'              => get_post_meta( $post->ID, '_kojaqom_address', true ),
		'phone'                => get_post_meta( $post->ID, '_kojaqom_phone', true ),
		'website'              => get_post_meta( $post->ID, '_kojaqom_website', true ),
		'instagram'            => get_post_meta( $post->ID, '_kojaqom_instagram', true ),
		'telegram'             => get_post_meta( $post->ID, '_kojaqom_telegram', true ),
		'eitaa'                => get_post_meta( $post->ID, '_kojaqom_eitaa', true ),
		'whatsapp'             => get_post_meta( $post->ID, '_kojaqom_whatsapp', true ),
		'has_physical_address' => get_post_meta( $post->ID, '_kojaqom_has_physical_address', true ),
		'lat'                  => get_post_meta( $post->ID, '_kojaqom_lat', true ) ?: '34.6416',
		'lng'                  => get_post_meta( $post->ID, '_kojaqom_lng', true ) ?: '50.8789',
		'price_level'          => get_post_meta( $post->ID, '_kojaqom_price_level', true ) ?: 'moderate',
		'rating'               => get_post_meta( $post->ID, '_kojaqom_rating', true ),
		'is_featured'          => get_post_meta( $post->ID, '_kojaqom_is_featured', true ),
		'is_promoted'          => get_post_meta( $post->ID, '_kojaqom_is_promoted', true ),
		'blue_tick'            => get_post_meta( $post->ID, '_kojaqom_blue_tick', true ),
		'gold_tick'            => get_post_meta( $post->ID, '_kojaqom_gold_tick', true ),
		'promotion_expires_at' => get_post_meta( $post->ID, '_kojaqom_promotion_expires_at', true ),
		'working_hours'        => get_post_meta( $post->ID, '_kojaqom_working_hours', true ),
		'gallery_ids'          => (string) get_post_meta( $post->ID, '_kojaqom_gallery_ids', true ),
	);

	$hours_decoded = json_decode( (string) $fields['working_hours'], true );
	if ( ! is_array( $hours_decoded ) ) {
		$hours_decoded = array();
	}

	$week_days = array(
		'saturday'  => 'شنبه',
		'sunday'    => 'یکشنبه',
		'monday'    => 'دوشنبه',
		'tuesday'   => 'سه‌شنبه',
		'wednesday' => 'چهارشنبه',
		'thursday'  => 'پنج‌شنبه',
		'friday'    => 'جمعه',
	);

	$gallery_id_list = array_values( array_filter( array_map( 'absint', explode( ',', $fields['gallery_ids'] ) ) ) );

	global $wpdb;
	$t                = kojaqom_get_tables();
	$current_owner_id = (int) $fields['owner_id'];
	$owners           = (array) $wpdb->get_results( "SELECT id, name, brand_name, phone, wp_user_id, portal_enabled FROM {$t['owners']} ORDER BY id DESC LIMIT 1000" );
	$current_owner_ob = null;
	if ( $current_owner_id > 0 ) {
		foreach ( $owners as $o ) {
			if ( (int) $o->id === $current_owner_id ) {
				$current_owner_ob = $o;
				break;
			}
		}
		if ( ! $current_owner_ob ) {
			$cur_row = $wpdb->get_row( $wpdb->prepare( "SELECT id, name, brand_name, phone, wp_user_id, portal_enabled FROM {$t['owners']} WHERE id = %d", $current_owner_id ) );
			if ( $cur_row ) {
				$current_owner_ob = $cur_row;
				array_unshift( $owners, $cur_row );
			}
		}
	}

	$related_blog_raw = (string) get_post_meta( $post->ID, '_kojaqom_related_blog_ids', true );
	$related_blog_ids = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $related_blog_raw ) ) ) ) );
	$all_blog_posts   = get_posts(
		array(
			'post_type'      => array( 'post', 'kojaqom_article' ),
			'post_status'    => 'publish',
			'posts_per_page' => 300,
			'orderby'        => 'date',
			'order'          => 'DESC',
		)
	);
	?>
	<table class="form-table" role="presentation">
		<tr>
			<th><label for="kq_place_type">نوع مکان / کسب‌وکار</label></th>
			<td>
				<select id="kq_place_type" name="kojaqom_place_type">
					<option value="landmark" <?php selected( $fields['place_type'], 'landmark' ); ?>>جاذبه تاریخی / گردشگری</option>
					<option value="business" <?php selected( $fields['place_type'], 'business' ); ?>>کسب‌وکار / فروشگاه / رستوران (حضوری)</option>
					<option value="online_business" <?php selected( $fields['place_type'], 'online_business' ); ?>>کسب‌وکار آنلاین قم (اینترنتی / پیج / بدون فروشگاه حضوری)</option>
					<option value="service" <?php selected( $fields['place_type'], 'service' ); ?>>خدمات شهری / هتل / درمانی</option>
				</select>
			</td>
		</tr>
		<tr>
			<th><label for="kq_delivery_scope">محدوده فعالیت / ارسال آنلاین</label></th>
			<td>
				<select id="kq_delivery_scope" name="kojaqom_delivery_scope">
					<option value="" <?php selected( $fields['delivery_scope'], '' ); ?>>— مشخص نشده / حضوری —</option>
					<option value="qom_only" <?php selected( $fields['delivery_scope'], 'qom_only' ); ?>>ارسال درون‌شهری قم</option>
					<option value="qom_and_iran" <?php selected( $fields['delivery_scope'], 'qom_and_iran' ); ?>>ارسال به قم و سراسر کشور</option>
					<option value="digital_service" <?php selected( $fields['delivery_scope'], 'digital_service' ); ?>>خدمات آنلاین و غیرحضوری</option>
				</select>
				<p class="description">برای کسب‌وکارهای آنلاین قم (فروشگاه‌های اینترنتی، پیج‌های اینستاگرام/ایتا و خدمات غیرحضوری) نیازی به پین نقشه نیست و این محدوده در کارت و صفحه اختصاصی نمایش داده می‌شود.</p>
			</td>
		</tr>
		<tr>
			<th><label for="kq_owner_id">مالک کسب‌وکار و اتصال به پنل (CRM)</label></th>
			<td>
				<select id="kq_owner_id" name="kojaqom_owner_id" style="min-width:290px;">
					<option value="0">— بدون مالک اختصاصی (ثبت‌شده توسط ادمین) —</option>
					<?php foreach ( $owners as $o ) :
						$has_wp = ! empty( $o->wp_user_id );
						?>
						<option value="<?php echo esc_attr( (string) $o->id ); ?>" <?php selected( $current_owner_id, (int) $o->id ); ?>>
							<?php echo esc_html( '#' . (int) $o->id . ' — ' . $o->name . ( $o->brand_name ? ' (' . $o->brand_name . ')' : '' ) . ( ! empty( $o->phone ) ? ' — ' . $o->phone : '' ) . ( $has_wp ? ' [پنل متصل]' : ' [بدون حساب پنل]' ) ); ?>
						</option>
					<?php endforeach; ?>
				</select>
				<div style="margin-top:6px;">
					<?php if ( $current_owner_ob ) : ?>
						<?php if ( ! empty( $current_owner_ob->wp_user_id ) && ! empty( $current_owner_ob->portal_enabled ) ) : ?>
							<span style="color:#0f766e;font-weight:600;">✓ پنل صاحب کسب‌وکار متصل و فعال است.</span>
						<?php else : ?>
							<span style="color:#b45309;font-weight:600;">⚠ مالک انتخاب شده اما حساب کاربری پنل متصل یا فعال نیست.</span>
						<?php endif; ?>
						&nbsp;<a href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-owners&s=' . rawurlencode( (string) $current_owner_ob->phone ) ) ); ?>">مدیریت پنل مالک در CRM ←</a>
					<?php else : ?>
						<span class="description">این کسب‌وکار هنوز به هیچ پنل مالکی متصل نیست. هر زمان که صاحب کسب‌وکار درخواست پنل داد، می‌توانید از فهرست بالا یا فرم زیر او را فوراً متصل کنید.</span>
					<?php endif; ?>
				</div>
				<?php if ( current_user_can( 'kojaqom_manage_owners' ) ) : ?>
					<details style="margin-top:8px;padding:10px 12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;max-width:620px;">
						<summary style="cursor:pointer;font-weight:600;color:#0f766e;">+ ساخت و اتصال سریع مالک و پنل جدید برای همین کسب‌وکار</summary>
						<p class="description" style="margin:6px 0 8px;">اگر صاحب این کسب‌وکار هنوز پرونده‌ای در CRM ندارد، نام و شماره موبایل او را وارد کنید تا هنگام ذخیره، پرونده مالک و حساب پنل کسب‌وکار به‌صورت خودکار ساخته و به این صفحه متصل شود.</p>
						<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
							<input type="text" name="kojaqom_quick_owner_name" placeholder="نام و نام خانوادگی مالک" class="regular-text" style="max-width:190px;" />
							<input type="text" name="kojaqom_quick_owner_phone" dir="ltr" placeholder="0912xxxxxxx" style="width:140px;" />
							<input type="email" name="kojaqom_quick_owner_email" dir="ltr" placeholder="ایمیل (اختیاری)" style="width:170px;" />
							<label><input type="checkbox" name="kojaqom_quick_owner_verified" value="1" checked /> تیک آبی (تاییدشده)</label>
						</div>
					</details>
				<?php endif; ?>
			</td>
		</tr>
		<tr>
			<th><label for="kq_brand_name">نام برند / مجموعه</label></th>
			<td><input type="text" id="kq_brand_name" name="kojaqom_brand_name" class="regular-text" value="<?php echo esc_attr( (string) $fields['brand_name'] ); ?>" /></td>
		</tr>
		<tr>
			<th><label for="kq_address">نشانی دقیق در قم</label></th>
			<td><textarea id="kq_address" name="kojaqom_address" rows="2" class="large-text"><?php echo esc_textarea( (string) $fields['address'] ); ?></textarea></td>
		</tr>
		<tr>
			<th><label for="kq_phone">شماره تماس</label></th>
			<td><input type="text" id="kq_phone" name="kojaqom_phone" dir="ltr" class="regular-text" value="<?php echo esc_attr( (string) $fields['phone'] ); ?>" /></td>
		</tr>
		<tr>
			<th><label for="kq_lat">موقعیت مکانی روی نقشه قم</label></th>
			<td>
				<p style="margin-top:0;">
					<label style="display:inline-flex;align-items:center;gap:6px;margin-bottom:6px;">
						<input type="checkbox" name="kojaqom_has_physical_address" value="1" <?php checked( $fields['has_physical_address'], '1' ); ?> />
						<span>نمایش آدرس حضوری روی نقشه (اختیاری برای کسب‌وکارهای آنلاین)</span>
					</label>
				</p>
				<p style="margin-top:0;">
					عرض (Lat): <input type="text" id="kq_lat" name="kojaqom_lat" dir="ltr" style="width:130px;" value="<?php echo esc_attr( (string) $fields['lat'] ); ?>" placeholder="34.6416" />
					&nbsp; طول (Lng): <input type="text" id="kq_lng" name="kojaqom_lng" dir="ltr" style="width:130px;" value="<?php echo esc_attr( (string) $fields['lng'] ); ?>" placeholder="50.8789" />
				</p>
				<div id="kq-admin-place-map" style="height:260px;max-width:640px;border:1px solid #cbd5e1;border-radius:8px;"></div>
				<p class="description">برای انتخاب دقیق موقعیت، روی نقشه قم کلیک کنید یا نشانگر را جابه‌جا نمایید.</p>
			</td>
		</tr>
		<tr>
			<th>گالری تصاویر مکان</th>
			<td>
				<input type="hidden" id="kq_gallery_ids" name="kojaqom_gallery_ids" value="<?php echo esc_attr( implode( ',', $gallery_id_list ) ); ?>" />
				<div id="kq-gallery-preview" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
					<?php foreach ( $gallery_id_list as $att_id ) :
						$thumb = wp_get_attachment_image_url( $att_id, 'thumbnail' );
						if ( ! $thumb ) {
							continue;
						}
						?>
						<div class="kq-gal-item" data-id="<?php echo esc_attr( (string) $att_id ); ?>" style="position:relative;width:84px;height:84px;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;">
							<img src="<?php echo esc_url( $thumb ); ?>" alt="" style="width:100%;height:100%;object-fit:cover;" />
							<button type="button" class="kq-gal-remove" title="حذف" style="position:absolute;top:2px;left:2px;background:#dc2626;color:#fff;border:none;border-radius:999px;width:20px;height:20px;cursor:pointer;line-height:1;">×</button>
						</div>
					<?php endforeach; ?>
				</div>
				<button type="button" class="button" id="kq-gallery-add-btn">افزودن تصاویر از کتابخانه رسانه</button>
				<button type="button" class="button button-link-delete" id="kq-gallery-clear-btn" style="margin-right:8px;">پاک کردن گالری</button>
			</td>
		</tr>
		<tr>
			<th><label for="kq_website">وب‌سایت و شبکه‌های اجتماعی</label></th>
			<td>
				<p><input type="url" id="kq_website" name="kojaqom_website" dir="ltr" class="regular-text" placeholder="https://example.ir" value="<?php echo esc_attr( (string) $fields['website'] ); ?>" /> وب‌سایت</p>
				<p><input type="text" name="kojaqom_instagram" dir="ltr" class="regular-text" placeholder="username" value="<?php echo esc_attr( (string) $fields['instagram'] ); ?>" /> اینستاگرام</p>
				<p><input type="text" name="kojaqom_eitaa" dir="ltr" class="regular-text" placeholder="eitaa_id" value="<?php echo esc_attr( (string) $fields['eitaa'] ); ?>" /> ایتا</p>
				<p><input type="text" name="kojaqom_telegram" dir="ltr" class="regular-text" placeholder="telegram_id" value="<?php echo esc_attr( (string) $fields['telegram'] ); ?>" /> تلگرام</p>
				<p><input type="text" name="kojaqom_whatsapp" dir="ltr" class="regular-text" placeholder="98912..." value="<?php echo esc_attr( (string) $fields['whatsapp'] ); ?>" /> واتساپ</p>
			</td>
		</tr>
		<tr>
			<th><label for="kq_price">سطح قیمت و امتیاز</label></th>
			<td>
				<select id="kq_price" name="kojaqom_price_level">
					<option value="economic" <?php selected( $fields['price_level'], 'economic' ); ?>>اقتصادی</option>
					<option value="moderate" <?php selected( $fields['price_level'], 'moderate' ); ?>>متوسط</option>
					<option value="upscale" <?php selected( $fields['price_level'], 'upscale' ); ?>>ویژه</option>
					<option value="luxury" <?php selected( $fields['price_level'], 'luxury' ); ?>>لوکس</option>
				</select>
				&nbsp; امتیاز (خالی = محاسبه خودکار از دیدگاه‌ها):
				<input type="number" step="0.1" min="0" max="5" name="kojaqom_rating" style="width:80px;" value="<?php echo esc_attr( (string) $fields['rating'] ); ?>" placeholder="0" />
			</td>
		</tr>
		<tr>
			<th>جایگاه برگزیده و تبلیغاتی</th>
			<td>
				<label><input type="checkbox" name="kojaqom_is_featured" value="1" <?php checked( $fields['is_featured'], '1' ); ?> /> مکان برگزیده (Featured)</label>
				&nbsp;&nbsp;
				<label><input type="checkbox" name="kojaqom_is_promoted" value="1" <?php checked( $fields['is_promoted'], '1' ); ?> /> جایگاه ویژه تبلیغاتی (VIP)</label>
				<p class="description">تاریخ انقضای تبلیغات (میلادی YYYY-MM-DD): <input type="date" name="kojaqom_promotion_expires_at" value="<?php echo esc_attr( (string) $fields['promotion_expires_at'] ); ?>" /></p>
			</td>
		</tr>
		<tr>
			<th>نشان‌های تایید (تیک آبی و طلایی)</th>
			<td>
				<?php
				$eff_ticks = function_exists( 'kojaqom_get_place_ticks' ) ? kojaqom_get_place_ticks( (int) $post->ID, true ) : array( 'blue' => false, 'gold' => false );
				?>
				<p style="margin-top:0;">
					<label style="margin-left:16px;"><input type="checkbox" name="kojaqom_blue_tick" value="1" <?php checked( $fields['blue_tick'], '1' ); ?> /> اعطای دستی <strong>تیک آبی</strong> (کسب‌وکار تاییدشده)</label>
					<label><input type="checkbox" name="kojaqom_gold_tick" value="1" <?php checked( $fields['gold_tick'], '1' ); ?> /> اعطای دستی <strong>تیک طلایی</strong> (نشان ویژه)</label>
				</p>
				<p class="description">
					وضعیت فعلی نمایش در سایت:
					<strong style="color:#0284c7;"><?php echo $eff_ticks['blue'] ? '✓ تیک آبی فعال' : 'تیک آبی غیرفعال'; ?></strong>
					&nbsp;|&nbsp;
					<strong style="color:#b45309;"><?php echo $eff_ticks['gold'] ? '★ تیک طلایی فعال' : 'تیک طلایی غیرفعال'; ?></strong>
					<br/>تیک آبی به‌صورت خودکار با «احراز هویت مالک در CRM» و تیک طلایی به‌صورت خودکار با «پلن‌های دارای تیک طلایی در تنظیمات پلن‌ها» نیز فعال می‌شود.
				</p>
			</td>
		</tr>
		<tr>
			<th>وضعیت نمایش صفحه عمومی<br/><small style="font-weight:400;color:#64748b;">(مستقل از مسدودی و قفل پنل)</small></th>
			<td>
				<?php
				$p_vis_status = function_exists( 'kojaqom_get_place_visibility_status' ) ? kojaqom_get_place_visibility_status( (int) $post->ID ) : 'public';
				$p_vis_notice = (string) get_post_meta( $post->ID, '_kojaqom_visibility_notice', true );
				$p_hide_until = (string) get_post_meta( $post->ID, '_kojaqom_hidden_until', true );
				$vis_bg       = 'page_blocked' === $p_vis_status ? '#fff1f2' : ( 'temp_hidden' === $p_vis_status ? '#fffbeb' : '#f8fafc' );
				$vis_border   = 'page_blocked' === $p_vis_status ? '#fecdd3' : ( 'temp_hidden' === $p_vis_status ? '#fde68a' : '#e2e8f0' );
				?>
				<div style="padding:10px 12px;background:<?php echo esc_attr( $vis_bg ); ?>;border:1px solid <?php echo esc_attr( $vis_border ); ?>;border-radius:8px;max-width:660px;">
					<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:8px;">
						<label style="font-weight:700;">حالت نمایش صفحه:
							<select name="kojaqom_visibility_status" style="margin-right:6px;">
								<option value="public" <?php selected( $p_vis_status, 'public' ); ?>>عمومی و فعال (نمایش عادی در سایت)</option>
								<option value="temp_hidden" <?php selected( $p_vis_status, 'temp_hidden' ); ?>>👁 مخفی کردن موقت از نمایش عمومی (بدون قفل پنل مالک)</option>
								<option value="page_blocked" <?php selected( $p_vis_status, 'page_blocked' ); ?>>⛔ مسدود کردن صفحه نمایشی کسب‌وکار (بدون قفل پنل مالک)</option>
							</select>
						</label>
						<label style="font-size:12px;">مخفی موقت تا تاریخ (اختیاری):
							<input type="date" name="kojaqom_hidden_until" value="<?php echo esc_attr( $p_hide_until ); ?>" dir="ltr" />
						</label>
					</div>
					<input type="text" name="kojaqom_visibility_notice" class="large-text" value="<?php echo esc_attr( $p_vis_notice ); ?>" placeholder="پیام نمایشی عمومی برای بازدیدکنندگان / صاحب کسب‌وکار در حالت مخفی یا صفحه مسدود (اختیاری)..." />
					<p class="description" style="margin:6px 0 0;">این تنظیم تنها صفحه نمایشی و لیست‌های عمومی همین کسب‌وکار را مخفی یا مسدود می‌کند و <strong>پنل صاحب کسب‌وکار را قفل نمی‌کند</strong>. در حالت «مخفی موقت»، اگر تاریخ پایان ثبت کنید پس از گذشت آن تاریخ صفحه خودکار عمومی می‌شود.</p>
				</div>
			</td>
		</tr>
		<tr>
			<th>مسدودیت کسب‌وکار متخلف و پیام محرمانه داخلی</th>
			<td>
				<?php
				$p_is_blk   = '1' === (string) get_post_meta( $post->ID, '_kojaqom_is_blocked', true );
				$o_is_blk   = $current_owner_ob && ! empty( $current_owner_ob->is_blocked );
				$p_conf_txt = (string) get_post_meta( $post->ID, '_kojaqom_internal_violation_note', true );
				if ( '' === trim( $p_conf_txt ) && $current_owner_ob && ! empty( $current_owner_ob->internal_violation_note ) ) {
					$p_conf_txt = (string) $current_owner_ob->internal_violation_note;
				}
				?>
				<div style="padding:10px 12px;background:<?php echo ( $p_is_blk || $o_is_blk ) ? '#fff1f2' : '#f8fafc'; ?>;border:1px solid <?php echo ( $p_is_blk || $o_is_blk ) ? '#fecdd3' : '#e2e8f0'; ?>;border-radius:8px;max-width:660px;">
					<p style="margin-top:0;">
						<label style="color:#991b1b;font-weight:700;">
							<input type="checkbox" name="kojaqom_is_blocked" value="1" <?php checked( $p_is_blk || $o_is_blk ); ?> />
							🚫 مسدود کردن (بلاک) این کسب‌وکار متخلف و مخفی‌سازی از نمایش عمومی
						</label>
					</p>
					<?php if ( $current_owner_ob && current_user_can( 'kojaqom_manage_owners' ) ) : ?>
						<p style="margin:0 0 8px;">
							<label>
								<input type="checkbox" name="kojaqom_sync_block_owner" value="1" checked />
								هم‌زمان وضعیت قفل/بازگشایی پنل صاحب کسب‌وکار متصل (بخش تیکت باز می‌ماند) نیز اعمال شود
							</label>
						</p>
					<?php endif; ?>
					<label for="kq_internal_violation_note" style="display:block;font-weight:600;color:#991b1b;margin-bottom:4px;">🔒 پیام محرمانه دلیل تخلف (فقط قابل مشاهده برای ادمین‌ها و اپراتورها — هرگز به مالک نمایش داده نمی‌شود):</label>
					<textarea id="kq_internal_violation_note" name="kojaqom_internal_violation_note" rows="3" class="large-text" placeholder="گزارش تخلف، دلیل بلاک و توضیحات محرمانه برای سایر ادمین‌ها و اپراتورها..."><?php echo esc_textarea( $p_conf_txt ); ?></textarea>
				</div>
			</td>
		</tr>
		<tr>
			<th>ساعات کاری هفته</th>
			<td>
				<table class="widefat striped" style="max-width:560px;">
					<thead>
						<tr>
							<th style="width:120px;">روز هفته</th>
							<th>ساعت شروع</th>
							<th>ساعت پایان</th>
							<th style="width:90px;">تعطیل</th>
						</tr>
					</thead>
					<tbody>
						<?php foreach ( $week_days as $dkey => $dlabel ) :
							$row    = isset( $hours_decoded[ $dkey ] ) && is_array( $hours_decoded[ $dkey ] ) ? $hours_decoded[ $dkey ] : array();
							$open   = (string) ( $row['open'] ?? '09:00' );
							$close  = (string) ( $row['close'] ?? '22:00' );
							$closed = ! empty( $row['closed'] );
							?>
							<tr>
								<td><strong><?php echo esc_html( $dlabel ); ?></strong></td>
								<td><input type="time" name="kq_hours[<?php echo esc_attr( $dkey ); ?>][open]" value="<?php echo esc_attr( $open ); ?>" dir="ltr" /></td>
								<td><input type="time" name="kq_hours[<?php echo esc_attr( $dkey ); ?>][close]" value="<?php echo esc_attr( $close ); ?>" dir="ltr" /></td>
								<td><label><input type="checkbox" name="kq_hours[<?php echo esc_attr( $dkey ); ?>][closed]" value="1" <?php checked( $closed ); ?> /> تعطیل</label></td>
							</tr>
						<?php endforeach; ?>
					</tbody>
				</table>
				<p class="description">جدول بالا به صورت خودکار به فرمت استاندارد ذخیره شده و وضعیت «اکنون باز است / بسته است» را محاسبه می‌کند.</p>
			</td>
		</tr>
		<tr>
			<th>مطالب وبلاگ و مجله مرتبط با این کسب‌وکار</th>
			<td>
				<p style="margin-top:0;">
					<input type="search" id="kq-rel-blog-filter" class="regular-text" placeholder="جستجوی عنوان نوشته وبلاگ یا مقاله مجله..." />
					<span class="description" style="margin-right:8px;">مطالب انتخاب‌شده در بخش «مطالب و مقالات مرتبط در وبلاگ» صفحه همین کسب‌وکار نمایش داده می‌شوند.</span>
				</p>
				<div id="kq-rel-blog-list" style="max-height:220px;overflow-y:auto;border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#fff;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px;margin-bottom:10px;">
					<?php if ( empty( $all_blog_posts ) ) : ?>
						<p class="description" style="margin:0;">هنوز نوشته وبلاگ یا مقاله مجله‌ای منتشر نشده است.</p>
					<?php else : ?>
						<?php foreach ( $all_blog_posts as $bp ) :
							$btitle = get_the_title( $bp );
							$btype  = 'kojaqom_article' === $bp->post_type ? 'مجله' : 'وبلاگ';
							?>
							<label class="kq-rel-blog-item" data-title="<?php echo esc_attr( mb_strtolower( $btitle ) ); ?>" style="display:flex;align-items:center;gap:6px;padding:5px 8px;border:1px solid #e2e8f0;border-radius:6px;">
								<input type="checkbox" name="kojaqom_related_blog_ids[]" value="<?php echo esc_attr( (string) $bp->ID ); ?>" <?php checked( in_array( (int) $bp->ID, $related_blog_ids, true ) ); ?> />
								<span><?php echo esc_html( $btitle ); ?> <small style="color:#0f766e;">(<?php echo esc_html( $btype ); ?>)</small></span>
							</label>
						<?php endforeach; ?>
					<?php endif; ?>
				</div>
				<label for="kq_rel_blog_urls" style="display:block;font-weight:600;margin-bottom:4px;">یا افزودن سریع با پیوند (URL) صفحات وبلاگ / مجله (هر لینک در یک خط):</label>
				<textarea id="kq_rel_blog_urls" name="kojaqom_related_blog_urls" rows="2" dir="ltr" class="large-text" placeholder="https://yoursite.ir/blog-post-slug/"></textarea>
				<p class="description">لینک‌های داخلی سایت پس از ذخیره به‌صورت خودکار شناسایی و به فهرست مطالب متصل‌شده اضافه می‌شوند.</p>
			</td>
		</tr>
	</table>
	<script>
	(function () {
		var f = document.getElementById('kq-rel-blog-filter');
		var box = document.getElementById('kq-rel-blog-list');
		if (!f || !box) return;
		f.addEventListener('input', function () {
			var q = f.value.trim().toLowerCase();
			box.querySelectorAll('.kq-rel-blog-item').forEach(function (el) {
				var t = el.getAttribute('data-title') || '';
				el.style.display = (!q || t.indexOf(q) !== -1) ? 'flex' : 'none';
			});
		});
	})();
	</script>

	<script>
	(function () {
		var inputEl = document.getElementById('kq_gallery_ids');
		var previewEl = document.getElementById('kq-gallery-preview');
		var addBtn = document.getElementById('kq-gallery-add-btn');
		var clearBtn = document.getElementById('kq-gallery-clear-btn');

		function syncIds() {
			if (!inputEl || !previewEl) return;
			var ids = [];
			previewEl.querySelectorAll('.kq-gal-item').forEach(function (item) {
				var id = parseInt(item.getAttribute('data-id'), 10);
				if (id > 0) ids.push(id);
			});
			inputEl.value = ids.join(',');
		}

		if (previewEl) {
			previewEl.addEventListener('click', function (e) {
				if (e.target && e.target.classList.contains('kq-gal-remove')) {
					var box = e.target.closest('.kq-gal-item');
					if (box) box.remove();
					syncIds();
				}
			});
		}

		if (clearBtn && previewEl) {
			clearBtn.addEventListener('click', function () {
				previewEl.textContent = '';
				syncIds();
			});
		}

		if (addBtn && previewEl) {
			addBtn.addEventListener('click', function (e) {
				e.preventDefault();
				if (typeof wp === 'undefined' || !wp.media) return;
				var frame = wp.media({
					title: 'انتخاب تصاویر گالری مکان',
					button: { text: 'افزودن به گالری' },
					multiple: true
				});
				frame.on('select', function () {
					var sel = frame.state().get('selection').toJSON();
					sel.forEach(function (att) {
						if (!att || !att.id || previewEl.querySelector('.kq-gal-item[data-id="' + att.id + '"]')) return;
						var url = (att.sizes && att.sizes.thumbnail && att.sizes.thumbnail.url) ? att.sizes.thumbnail.url : att.url;
						var wrap = document.createElement('div');
						wrap.className = 'kq-gal-item';
						wrap.setAttribute('data-id', String(att.id));
						wrap.style.cssText = 'position:relative;width:84px;height:84px;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;';
						var img = document.createElement('img');
						img.src = url;
						img.style.cssText = 'width:100%;height:100%;object-fit:cover;';
						var rm = document.createElement('button');
						rm.type = 'button';
						rm.className = 'kq-gal-remove';
						rm.textContent = '×';
						rm.style.cssText = 'position:absolute;top:2px;left:2px;background:#dc2626;color:#fff;border:none;border-radius:999px;width:20px;height:20px;cursor:pointer;line-height:1;';
						wrap.appendChild(img);
						wrap.appendChild(rm);
						previewEl.appendChild(wrap);
					});
					syncIds();
				});
				frame.open();
			});
		}
	})();
	</script>
	<?php
	kojaqom_render_admin_map_picker_script( 'kq-admin-place-map', 'kq_lat', 'kq_lng' );
}

/**
 * Render Event Metabox HTML.
 */
function kojaqom_render_event_metabox( WP_Post $post ): void {
	wp_nonce_field( 'kojaqom_save_event_meta', 'kojaqom_event_meta_nonce' );
	$date_iso   = get_post_meta( $post->ID, '_kojaqom_event_date', true );
	$date_label = get_post_meta( $post->ID, '_kojaqom_event_date_label', true );
	$time_label = get_post_meta( $post->ID, '_kojaqom_event_time_label', true );
	$location   = get_post_meta( $post->ID, '_kojaqom_event_location', true );
	$organizer  = get_post_meta( $post->ID, '_kojaqom_event_organizer', true );
	$price      = get_post_meta( $post->ID, '_kojaqom_event_price', true );
	$status     = get_post_meta( $post->ID, '_kojaqom_event_status', true ) ?: 'upcoming';
	$featured   = get_post_meta( $post->ID, '_kojaqom_is_featured', true );
	$lat        = get_post_meta( $post->ID, '_kojaqom_lat', true ) ?: '34.6416';
	$lng        = get_post_meta( $post->ID, '_kojaqom_lng', true ) ?: '50.8789';
	?>
	<table class="form-table" role="presentation">
		<tr>
			<th><label for="kq_ev_date_iso">تاریخ استاندارد شروع (سئو گوگل)</label></th>
			<td>
				<input type="date" id="kq_ev_date_iso" name="kojaqom_event_date" dir="ltr" value="<?php echo esc_attr( (string) $date_iso ); ?>" />
				<p class="description">برای ثبت دقیق تاریخ شروع رویداد در نتایج گوگل (Schema.org Event) وارد شود.</p>
			</td>
		</tr>
		<tr>
			<th><label for="kq_ev_date">تاریخ برگزاری (متن نمایشی فارسی)</label></th>
			<td><input type="text" id="kq_ev_date" name="kojaqom_event_date_label" class="regular-text" value="<?php echo esc_attr( (string) $date_label ); ?>" placeholder="۱۵ تا ۲۲ آذر ۱۴۰۵" /></td>
		</tr>
		<tr>
			<th><label for="kq_ev_time">ساعت برگزاری</label></th>
			<td><input type="text" id="kq_ev_time" name="kojaqom_event_time_label" class="regular-text" value="<?php echo esc_attr( (string) $time_label ); ?>" placeholder="۱۶:۰۰ تا ۲۲:۳۰" /></td>
		</tr>
		<tr>
			<th><label for="kq_ev_loc">محل برگزاری</label></th>
			<td><input type="text" id="kq_ev_loc" name="kojaqom_event_location" class="regular-text" value="<?php echo esc_attr( (string) $location ); ?>" /></td>
		</tr>
		<tr>
			<th><label for="kq_ev_org">برگزارکننده</label></th>
			<td><input type="text" id="kq_ev_org" name="kojaqom_event_organizer" class="regular-text" value="<?php echo esc_attr( (string) $organizer ); ?>" /></td>
		</tr>
		<tr>
			<th><label for="kq_ev_price">هزینه بلیت / ورود</label></th>
			<td><input type="text" id="kq_ev_price" name="kojaqom_event_price" class="regular-text" value="<?php echo esc_attr( (string) $price ); ?>" placeholder="ورود آزاد و رایگان" /></td>
		</tr>
		<tr>
			<th><label for="kq_ev_status">وضعیت رویداد</label></th>
			<td>
				<select id="kq_ev_status" name="kojaqom_event_status">
					<option value="upcoming" <?php selected( $status, 'upcoming' ); ?>>در پیش رو</option>
					<option value="ongoing" <?php selected( $status, 'ongoing' ); ?>>در حال برگزاری</option>
					<option value="ended" <?php selected( $status, 'ended' ); ?>>برگزار شده</option>
				</select>
				&nbsp;
				<label><input type="checkbox" name="kojaqom_is_featured" value="1" <?php checked( $featured, '1' ); ?> /> رویداد ویژه</label>
			</td>
		</tr>
		<tr>
			<th>موقعیت روی نقشه قم</th>
			<td>
				<p style="margin-top:0;">
					عرض: <input type="text" id="kq_ev_lat" name="kojaqom_lat" dir="ltr" style="width:130px;" value="<?php echo esc_attr( (string) $lat ); ?>" />
					&nbsp; طول: <input type="text" id="kq_ev_lng" name="kojaqom_lng" dir="ltr" style="width:130px;" value="<?php echo esc_attr( (string) $lng ); ?>" />
				</p>
				<div id="kq-admin-event-map" style="height:240px;max-width:620px;border:1px solid #cbd5e1;border-radius:8px;"></div>
			</td>
		</tr>
	</table>
	<?php
	kojaqom_render_admin_map_picker_script( 'kq-admin-event-map', 'kq_ev_lat', 'kq_ev_lng' );
}

/**
 * Save Place Metabox securely.
 */
add_action(
	'save_post_kojaqom_place',
	static function ( int $post_id ): void {
		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}
		if ( ! isset( $_POST['kojaqom_place_meta_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['kojaqom_place_meta_nonce'] ) ), 'kojaqom_save_place_meta' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		$allowed_types  = array( 'landmark', 'business', 'online_business', 'service' );
		$allowed_scopes = array( '', 'qom_only', 'qom_and_iran', 'digital_service' );
		$allowed_prices = array( 'economic', 'moderate', 'upscale', 'luxury' );

		$ptype = isset( $_POST['kojaqom_place_type'] ) ? sanitize_key( wp_unslash( $_POST['kojaqom_place_type'] ) ) : 'business';
		$scope = isset( $_POST['kojaqom_delivery_scope'] ) ? sanitize_key( wp_unslash( $_POST['kojaqom_delivery_scope'] ) ) : '';
		$price = isset( $_POST['kojaqom_price_level'] ) ? sanitize_key( wp_unslash( $_POST['kojaqom_price_level'] ) ) : 'moderate';

		update_post_meta( $post_id, '_kojaqom_place_type', in_array( $ptype, $allowed_types, true ) ? $ptype : 'business' );
		update_post_meta( $post_id, '_kojaqom_delivery_scope', in_array( $scope, $allowed_scopes, true ) ? $scope : '' );
		update_post_meta( $post_id, '_kojaqom_price_level', in_array( $price, $allowed_prices, true ) ? $price : 'moderate' );
		$owner_id_to_save = isset( $_POST['kojaqom_owner_id'] ) ? absint( $_POST['kojaqom_owner_id'] ) : 0;
		$q_owner_name     = sanitize_text_field( wp_unslash( $_POST['kojaqom_quick_owner_name'] ?? '' ) );
		$q_owner_phone    = sanitize_text_field( wp_unslash( $_POST['kojaqom_quick_owner_phone'] ?? '' ) );
		$q_owner_email    = sanitize_email( wp_unslash( $_POST['kojaqom_quick_owner_email'] ?? '' ) );
		if ( '' !== $q_owner_name && '' !== $q_owner_phone && current_user_can( 'kojaqom_manage_owners' ) ) {
			global $wpdb;
			$t          = kojaqom_get_tables();
			$norm_phone = function_exists( 'kojaqom_normalize_iran_mobile' ) ? kojaqom_normalize_iran_mobile( $q_owner_phone ) : '';
			$store_ph   = '' !== $norm_phone ? $norm_phone : $q_owner_phone;
			$existing_o = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE phone = %s OR phone = %s LIMIT 1", $store_ph, $q_owner_phone ) );
			if ( $existing_o ) {
				$owner_id_to_save = (int) $existing_o->id;
				if ( empty( $existing_o->wp_user_id ) && function_exists( 'kojaqom_provision_owner_wp_user' ) ) {
					kojaqom_provision_owner_wp_user( $owner_id_to_save, (string) $existing_o->name, $store_ph, (string) ( $existing_o->email ?: $q_owner_email ) );
				}
				$wpdb->update( $t['owners'], array( 'portal_enabled' => 1, 'updated_at' => current_time( 'mysql' ) ), array( 'id' => $owner_id_to_save ), array( '%d', '%s' ), array( '%d' ) );
			} else {
				$wpdb->insert(
					$t['owners'],
					array(
						'name'           => $q_owner_name,
						'brand_name'     => sanitize_text_field( wp_unslash( $_POST['kojaqom_brand_name'] ?? '' ) ) ?: get_the_title( $post_id ),
						'phone'          => $store_ph,
						'email'          => $q_owner_email,
						'verified'       => ! empty( $_POST['kojaqom_quick_owner_verified'] ) ? 1 : 0,
						'plan_type'      => 'free',
						'portal_enabled' => 1,
						'created_at'     => current_time( 'mysql' ),
						'updated_at'     => current_time( 'mysql' ),
					),
					array( '%s', '%s', '%s', '%s', '%d', '%s', '%d', '%s', '%s' )
				);
				$owner_id_to_save = (int) $wpdb->insert_id;
				if ( $owner_id_to_save > 0 && function_exists( 'kojaqom_provision_owner_wp_user' ) ) {
					kojaqom_provision_owner_wp_user( $owner_id_to_save, $q_owner_name, $store_ph, $q_owner_email );
				}
			}
		}

		update_post_meta( $post_id, '_kojaqom_owner_id', $owner_id_to_save );
		update_post_meta( $post_id, '_kojaqom_brand_name', sanitize_text_field( wp_unslash( $_POST['kojaqom_brand_name'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_address', sanitize_textarea_field( wp_unslash( $_POST['kojaqom_address'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_phone', sanitize_text_field( wp_unslash( $_POST['kojaqom_phone'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_website', esc_url_raw( wp_unslash( $_POST['kojaqom_website'] ?? '' ), array( 'http', 'https' ) ) );
		update_post_meta( $post_id, '_kojaqom_instagram', sanitize_text_field( wp_unslash( $_POST['kojaqom_instagram'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_telegram', sanitize_text_field( wp_unslash( $_POST['kojaqom_telegram'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_eitaa', sanitize_text_field( wp_unslash( $_POST['kojaqom_eitaa'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_whatsapp', sanitize_text_field( wp_unslash( $_POST['kojaqom_whatsapp'] ?? '' ) ) );

		$clean_addr_meta = trim( sanitize_textarea_field( wp_unslash( $_POST['kojaqom_address'] ?? '' ) ) );
		$has_phys_meta   = ! empty( $_POST['kojaqom_has_physical_address'] ) && '' !== $clean_addr_meta;
		update_post_meta( $post_id, '_kojaqom_has_physical_address', $has_phys_meta ? '1' : '0' );

		$raw_lat = isset( $_POST['kojaqom_lat'] ) ? (float) wp_unslash( $_POST['kojaqom_lat'] ) : 34.6416;
		$raw_lng = isset( $_POST['kojaqom_lng'] ) ? (float) wp_unslash( $_POST['kojaqom_lng'] ) : 50.8789;
		$lat     = ( $raw_lat >= -90.0 && $raw_lat <= 90.0 && 0.0 !== $raw_lat ) ? $raw_lat : 34.6416;
		$lng     = ( $raw_lng >= -180.0 && $raw_lng <= 180.0 && 0.0 !== $raw_lng ) ? $raw_lng : 50.8789;
		update_post_meta( $post_id, '_kojaqom_lat', $lat );
		update_post_meta( $post_id, '_kojaqom_lng', $lng );

		$raw_rating = isset( $_POST['kojaqom_rating'] ) && '' !== trim( (string) wp_unslash( $_POST['kojaqom_rating'] ) )
			? (float) wp_unslash( $_POST['kojaqom_rating'] )
			: 0.0;
		$rating     = ( $raw_rating >= 1.0 && $raw_rating <= 5.0 ) ? round( $raw_rating, 1 ) : 0.0;
		update_post_meta( $post_id, '_kojaqom_rating', $rating );
		update_post_meta( $post_id, '_kojaqom_is_featured', ! empty( $_POST['kojaqom_is_featured'] ) ? '1' : '0' );
		update_post_meta( $post_id, '_kojaqom_is_promoted', ! empty( $_POST['kojaqom_is_promoted'] ) ? '1' : '0' );
		update_post_meta( $post_id, '_kojaqom_blue_tick', ! empty( $_POST['kojaqom_blue_tick'] ) ? '1' : '0' );
		update_post_meta( $post_id, '_kojaqom_gold_tick', ! empty( $_POST['kojaqom_gold_tick'] ) ? '1' : '0' );
		update_post_meta( $post_id, '_kojaqom_promotion_expires_at', sanitize_text_field( wp_unslash( $_POST['kojaqom_promotion_expires_at'] ?? '' ) ) );

		// Save independent public display page visibility (public / temp_hidden / page_blocked — separate from violation block).
		if ( isset( $_POST['kojaqom_visibility_status'] ) && function_exists( 'kojaqom_set_place_visibility_status' ) ) {
			$prev_vis   = function_exists( 'kojaqom_get_place_visibility_status' ) ? kojaqom_get_place_visibility_status( $post_id ) : 'public';
			$new_vis    = sanitize_key( wp_unslash( $_POST['kojaqom_visibility_status'] ) );
			$vis_notice = sanitize_text_field( wp_unslash( $_POST['kojaqom_visibility_notice'] ?? '' ) );
			$hide_until = sanitize_text_field( wp_unslash( $_POST['kojaqom_hidden_until'] ?? '' ) );
			if (
				$new_vis !== $prev_vis
				|| $vis_notice !== (string) get_post_meta( $post_id, '_kojaqom_visibility_notice', true )
				|| $hide_until !== (string) get_post_meta( $post_id, '_kojaqom_hidden_until', true )
			) {
				kojaqom_set_place_visibility_status( $post_id, $new_vis, $vis_notice, $hide_until );
			}
		}

		// Save business violation block state & confidential staff-only violation note.
		$prev_blocked = ( '1' === (string) get_post_meta( $post_id, '_kojaqom_is_blocked', true ) );
		$new_blocked  = ! empty( $_POST['kojaqom_is_blocked'] );
		$conf_note    = mb_substr( sanitize_textarea_field( wp_unslash( $_POST['kojaqom_internal_violation_note'] ?? '' ) ), 0, 3000 );
		update_post_meta( $post_id, '_kojaqom_is_blocked', $new_blocked ? '1' : '0' );
		update_post_meta( $post_id, '_kojaqom_internal_violation_note', $conf_note );
		if ( $new_blocked && ! $prev_blocked ) {
			update_post_meta( $post_id, '_kojaqom_blocked_at', current_time( 'mysql' ) );
			update_post_meta( $post_id, '_kojaqom_blocked_by', get_current_user_id() );
		}
		$saved_owner_id = (int) get_post_meta( $post_id, '_kojaqom_owner_id', true );
		if (
			$saved_owner_id > 0
			&& ! empty( $_POST['kojaqom_sync_block_owner'] )
			&& current_user_can( 'kojaqom_manage_owners' )
			&& function_exists( 'kojaqom_sync_owner_block_state' )
			&& ( $new_blocked !== $prev_blocked || $new_blocked )
		) {
			kojaqom_sync_owner_block_state( $saved_owner_id, $new_blocked, $conf_note, '', true );
		}

		// Save sanitized multi-image gallery IDs.
		$gal_raw = sanitize_text_field( wp_unslash( $_POST['kojaqom_gallery_ids'] ?? '' ) );
		$gal_ids = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $gal_raw ) ) ) ) );
		update_post_meta( $post_id, '_kojaqom_gallery_ids', implode( ',', $gal_ids ) );

		// Save related blog/magazine post IDs (checkboxes + resolved internal URLs).
		$rel_ids_raw = isset( $_POST['kojaqom_related_blog_ids'] ) && is_array( $_POST['kojaqom_related_blog_ids'] )
			? $_POST['kojaqom_related_blog_ids']
			: array();
		$rel_ids     = array_values( array_unique( array_filter( array_map( 'absint', $rel_ids_raw ) ) ) );
		$rel_urls    = sanitize_textarea_field( wp_unslash( $_POST['kojaqom_related_blog_urls'] ?? '' ) );
		if ( '' !== $rel_urls && function_exists( 'kojaqom_resolve_internal_blog_ids_from_text' ) ) {
			$resolved = kojaqom_resolve_internal_blog_ids_from_text( $rel_urls );
			if ( ! empty( $resolved['post_ids'] ) ) {
				$rel_ids = array_values( array_unique( array_merge( $rel_ids, $resolved['post_ids'] ) ) );
			}
		}
		update_post_meta( $post_id, '_kojaqom_related_blog_ids', implode( ',', $rel_ids ) );

		// Save structured 7-day visual working hours table as clean JSON.
		if ( isset( $_POST['kq_hours'] ) && is_array( $_POST['kq_hours'] ) ) {
			$raw_hours   = wp_unslash( $_POST['kq_hours'] );
			$valid_days  = array( 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday' );
			$clean_hours = array();
			foreach ( $valid_days as $day ) {
				$drow   = isset( $raw_hours[ $day ] ) && is_array( $raw_hours[ $day ] ) ? $raw_hours[ $day ] : array();
				$open   = preg_match( '/^\d{2}:\d{2}$/', (string) ( $drow['open'] ?? '' ) ) ? (string) $drow['open'] : '09:00';
				$close  = preg_match( '/^\d{2}:\d{2}$/', (string) ( $drow['close'] ?? '' ) ) ? (string) $drow['close'] : '22:00';
				$closed = ! empty( $drow['closed'] );
				$clean_hours[ $day ] = array(
					'open'   => $open,
					'close'  => $close,
					'closed' => $closed,
				);
			}
			update_post_meta( $post_id, '_kojaqom_working_hours', wp_json_encode( $clean_hours ) );
		}

		kojaqom_sync_place_geo_row( $post_id );
	}
);

/**
 * Save Event Metabox securely.
 */
add_action(
	'save_post_kojaqom_event',
	static function ( int $post_id ): void {
		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}
		if ( ! isset( $_POST['kojaqom_event_meta_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['kojaqom_event_meta_nonce'] ) ), 'kojaqom_save_event_meta' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		$ev_iso = sanitize_text_field( wp_unslash( $_POST['kojaqom_event_date'] ?? '' ) );
		update_post_meta( $post_id, '_kojaqom_event_date', preg_match( '/^\d{4}-\d{2}-\d{2}$/', $ev_iso ) ? $ev_iso : '' );
		update_post_meta( $post_id, '_kojaqom_event_date_label', sanitize_text_field( wp_unslash( $_POST['kojaqom_event_date_label'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_event_time_label', sanitize_text_field( wp_unslash( $_POST['kojaqom_event_time_label'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_event_location', sanitize_text_field( wp_unslash( $_POST['kojaqom_event_location'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_event_organizer', sanitize_text_field( wp_unslash( $_POST['kojaqom_event_organizer'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_event_price', sanitize_text_field( wp_unslash( $_POST['kojaqom_event_price'] ?? '' ) ) );

		$st = sanitize_key( wp_unslash( $_POST['kojaqom_event_status'] ?? 'upcoming' ) );
		update_post_meta( $post_id, '_kojaqom_event_status', in_array( $st, array( 'upcoming', 'ongoing', 'ended' ), true ) ? $st : 'upcoming' );
		update_post_meta( $post_id, '_kojaqom_is_featured', ! empty( $_POST['kojaqom_is_featured'] ) ? '1' : '0' );
		$ev_lat = (float) wp_unslash( $_POST['kojaqom_lat'] ?? 34.6416 );
		$ev_lng = (float) wp_unslash( $_POST['kojaqom_lng'] ?? 50.8789 );
		update_post_meta( $post_id, '_kojaqom_lat', ( $ev_lat >= -90.0 && $ev_lat <= 90.0 && 0.0 !== $ev_lat ) ? $ev_lat : 34.6416 );
		update_post_meta( $post_id, '_kojaqom_lng', ( $ev_lng >= -180.0 && $ev_lng <= 180.0 && 0.0 !== $ev_lng ) ? $ev_lng : 50.8789 );
	}
);

/**
 * Render Curated Collection Metabox HTML (`kojaqom_collection`).
 */
function kojaqom_render_collection_metabox( WP_Post $post ): void {
	wp_nonce_field( 'kojaqom_save_collection_meta', 'kojaqom_collection_meta_nonce' );
	$scope        = (string) ( get_post_meta( $post->ID, '_kojaqom_collection_scope', true ) ?: 'physical' );
	$badge        = (string) get_post_meta( $post->ID, '_kojaqom_collection_badge', true );
	$featured     = (string) get_post_meta( $post->ID, '_kojaqom_is_featured', true );
	$selected_raw = (string) get_post_meta( $post->ID, '_kojaqom_collection_place_ids', true );
	$selected_ids = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $selected_raw ) ) ) ) );

	$all_places = get_posts(
		array(
			'post_type'      => 'kojaqom_place',
			'post_status'    => 'publish',
			'posts_per_page' => 500,
			'orderby'        => 'title',
			'order'          => 'ASC',
		)
	);
	?>
	<table class="form-table" role="presentation">
		<tr>
			<th><label for="kq_col_scope">نوع کالکشن</label></th>
			<td>
				<select id="kq_col_scope" name="kojaqom_collection_scope">
					<option value="physical" <?php selected( $scope, 'physical' ); ?>>مکان‌ها و گردشگری حضوری قم</option>
					<option value="online" <?php selected( $scope, 'online' ); ?>>کسب‌وکارهای آنلاین قم</option>
					<option value="mixed" <?php selected( $scope, 'mixed' ); ?>>ترکیبی (حضوری و آنلاین)</option>
				</select>
				&nbsp;
				<label><input type="checkbox" name="kojaqom_is_featured" value="1" <?php checked( $featured, '1' ); ?> /> نمایش ویژه در صفحه نخست</label>
			</td>
		</tr>
		<tr>
			<th><label for="kq_col_badge">برچسب کوتاه روی کارت</label></th>
			<td>
				<input type="text" id="kq_col_badge" name="kojaqom_collection_badge" class="regular-text" value="<?php echo esc_attr( $badge ); ?>" placeholder="مثال: منتخب تحریریه، راهنمای زائران، ویژه آنلاین" />
			</td>
		</tr>
		<tr>
			<th>انتخاب مکان‌ها و کسب‌وکارهای این کالکشن</th>
			<td>
				<p style="margin-top:0;">
					<input type="search" id="kq-col-place-filter" class="regular-text" placeholder="جستجوی سریع نام مکان یا کسب‌وکار..." />
					<span class="description" style="margin-right:8px;">موارد انتخاب‌شده در صفحه اختصاصی این کالکشن نمایش داده می‌شوند.</span>
				</p>
				<div id="kq-col-places-list" style="max-height:280px;overflow-y:auto;border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#fff;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px;">
					<?php if ( empty( $all_places ) ) : ?>
						<p class="description">هنوز مکانی منتشر نشده است.</p>
					<?php else : ?>
						<?php foreach ( $all_places as $pl ) :
							$is_on = 'online_business' === (string) get_post_meta( $pl->ID, '_kojaqom_place_type', true );
							$title = get_the_title( $pl );
							?>
							<label class="kq-col-place-item" data-title="<?php echo esc_attr( mb_strtolower( $title ) ); ?>" style="display:flex;align-items:center;gap:6px;padding:5px 8px;border:1px solid #e2e8f0;border-radius:6px;">
								<input type="checkbox" name="kojaqom_collection_place_ids[]" value="<?php echo esc_attr( (string) $pl->ID ); ?>" <?php checked( in_array( (int) $pl->ID, $selected_ids, true ) ); ?> />
								<span><?php echo esc_html( $title ); ?><?php echo $is_on ? ' <small style="color:#4338ca;">(آنلاین)</small>' : ''; ?></span>
							</label>
						<?php endforeach; ?>
					<?php endif; ?>
				</div>
			</td>
		</tr>
	</table>
	<script>
	(function () {
		var inp = document.getElementById('kq-col-place-filter');
		var box = document.getElementById('kq-col-places-list');
		if (!inp || !box) return;
		inp.addEventListener('input', function () {
			var q = inp.value.trim().toLowerCase();
			box.querySelectorAll('.kq-col-place-item').forEach(function (el) {
				var t = el.getAttribute('data-title') || '';
				el.style.display = (!q || t.indexOf(q) !== -1) ? 'flex' : 'none';
			});
		});
	})();
	</script>
	<?php
}

/**
 * Save Curated Collection Metabox securely.
 */
add_action(
	'save_post_kojaqom_collection',
	static function ( int $post_id ): void {
		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}
		if ( ! isset( $_POST['kojaqom_collection_meta_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['kojaqom_collection_meta_nonce'] ) ), 'kojaqom_save_collection_meta' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		$scope = sanitize_key( wp_unslash( $_POST['kojaqom_collection_scope'] ?? 'physical' ) );
		update_post_meta( $post_id, '_kojaqom_collection_scope', in_array( $scope, array( 'physical', 'online', 'mixed' ), true ) ? $scope : 'physical' );
		update_post_meta( $post_id, '_kojaqom_collection_badge', mb_substr( sanitize_text_field( wp_unslash( $_POST['kojaqom_collection_badge'] ?? '' ) ), 0, 60 ) );
		update_post_meta( $post_id, '_kojaqom_is_featured', ! empty( $_POST['kojaqom_is_featured'] ) ? '1' : '0' );

		$raw_ids   = isset( $_POST['kojaqom_collection_place_ids'] ) && is_array( $_POST['kojaqom_collection_place_ids'] )
			? $_POST['kojaqom_collection_place_ids']
			: array();
		$clean_ids = array_values( array_unique( array_filter( array_map( 'absint', $raw_ids ) ) ) );
		update_post_meta( $post_id, '_kojaqom_collection_place_ids', implode( ',', $clean_ids ) );
	}
);
