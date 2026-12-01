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
	}
);

/**
 * Render inline Leaflet pin-picker script shared by Place and Event metaboxes.
 */
function kojaqom_render_admin_map_picker_script( string $map_id, string $lat_id, string $lng_id ): void {
	?>
	<script>
	(function () {
		document.addEventListener('DOMContentLoaded', function () {
			var mapEl = document.getElementById(<?php echo wp_json_encode( $map_id ); ?>);
			var latEl = document.getElementById(<?php echo wp_json_encode( $lat_id ); ?>);
			var lngEl = document.getElementById(<?php echo wp_json_encode( $lng_id ); ?>);
			if (!mapEl || !latEl || !lngEl || typeof window.L === 'undefined') {
				return;
			}
			var initLat = parseFloat(latEl.value) || 34.6416;
			var initLng = parseFloat(lngEl.value) || 50.8789;
			var map = L.map(mapEl).setView([initLat, initLng], 14);
			L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
				maxZoom: 19,
				attribution: '&copy; OpenStreetMap'
			}).addTo(map);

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
		'owner_id'             => get_post_meta( $post->ID, '_kojaqom_owner_id', true ),
		'brand_name'           => get_post_meta( $post->ID, '_kojaqom_brand_name', true ),
		'address'              => get_post_meta( $post->ID, '_kojaqom_address', true ),
		'phone'                => get_post_meta( $post->ID, '_kojaqom_phone', true ),
		'website'              => get_post_meta( $post->ID, '_kojaqom_website', true ),
		'instagram'            => get_post_meta( $post->ID, '_kojaqom_instagram', true ),
		'telegram'             => get_post_meta( $post->ID, '_kojaqom_telegram', true ),
		'eitaa'                => get_post_meta( $post->ID, '_kojaqom_eitaa', true ),
		'whatsapp'             => get_post_meta( $post->ID, '_kojaqom_whatsapp', true ),
		'lat'                  => get_post_meta( $post->ID, '_kojaqom_lat', true ) ?: '34.6416',
		'lng'                  => get_post_meta( $post->ID, '_kojaqom_lng', true ) ?: '50.8789',
		'price_level'          => get_post_meta( $post->ID, '_kojaqom_price_level', true ) ?: 'moderate',
		'rating'               => get_post_meta( $post->ID, '_kojaqom_rating', true ),
		'is_featured'          => get_post_meta( $post->ID, '_kojaqom_is_featured', true ),
		'is_promoted'          => get_post_meta( $post->ID, '_kojaqom_is_promoted', true ),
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
	$owners           = (array) $wpdb->get_results( "SELECT id, name, brand_name, phone FROM {$t['owners']} ORDER BY id DESC LIMIT 1000" );
	if ( $current_owner_id > 0 ) {
		$found_current = false;
		foreach ( $owners as $o ) {
			if ( (int) $o->id === $current_owner_id ) {
				$found_current = true;
				break;
			}
		}
		if ( ! $found_current ) {
			$cur_row = $wpdb->get_row( $wpdb->prepare( "SELECT id, name, brand_name, phone FROM {$t['owners']} WHERE id = %d", $current_owner_id ) );
			if ( $cur_row ) {
				array_unshift( $owners, $cur_row );
			}
		}
	}
	?>
	<table class="form-table" role="presentation">
		<tr>
			<th><label for="kq_place_type">نوع مکان</label></th>
			<td>
				<select id="kq_place_type" name="kojaqom_place_type">
					<option value="landmark" <?php selected( $fields['place_type'], 'landmark' ); ?>>جاذبه تاریخی / گردشگری</option>
					<option value="business" <?php selected( $fields['place_type'], 'business' ); ?>>کسب‌وکار / فروشگاه / رستوران</option>
					<option value="service" <?php selected( $fields['place_type'], 'service' ); ?>>خدمات شهری / هتل / درمانی</option>
				</select>
			</td>
		</tr>
		<tr>
			<th><label for="kq_owner_id">مالک کسب‌وکار (CRM)</label></th>
			<td>
				<select id="kq_owner_id" name="kojaqom_owner_id" style="min-width:260px;">
					<option value="0">— بدون مالک اختصاصی —</option>
					<?php foreach ( $owners as $o ) : ?>
						<option value="<?php echo esc_attr( (string) $o->id ); ?>" <?php selected( $current_owner_id, (int) $o->id ); ?>>
							<?php echo esc_html( '#' . (int) $o->id . ' — ' . $o->name . ( $o->brand_name ? ' (' . $o->brand_name . ')' : '' ) . ( ! empty( $o->phone ) ? ' — ' . $o->phone : '' ) ); ?>
						</option>
					<?php endforeach; ?>
				</select>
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
	</table>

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

		$allowed_types  = array( 'landmark', 'business', 'service' );
		$allowed_prices = array( 'economic', 'moderate', 'upscale', 'luxury' );

		$ptype = isset( $_POST['kojaqom_place_type'] ) ? sanitize_key( wp_unslash( $_POST['kojaqom_place_type'] ) ) : 'business';
		$price = isset( $_POST['kojaqom_price_level'] ) ? sanitize_key( wp_unslash( $_POST['kojaqom_price_level'] ) ) : 'moderate';

		update_post_meta( $post_id, '_kojaqom_place_type', in_array( $ptype, $allowed_types, true ) ? $ptype : 'business' );
		update_post_meta( $post_id, '_kojaqom_price_level', in_array( $price, $allowed_prices, true ) ? $price : 'moderate' );
		update_post_meta( $post_id, '_kojaqom_owner_id', isset( $_POST['kojaqom_owner_id'] ) ? absint( $_POST['kojaqom_owner_id'] ) : 0 );
		update_post_meta( $post_id, '_kojaqom_brand_name', sanitize_text_field( wp_unslash( $_POST['kojaqom_brand_name'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_address', sanitize_textarea_field( wp_unslash( $_POST['kojaqom_address'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_phone', sanitize_text_field( wp_unslash( $_POST['kojaqom_phone'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_website', esc_url_raw( wp_unslash( $_POST['kojaqom_website'] ?? '' ), array( 'http', 'https' ) ) );
		update_post_meta( $post_id, '_kojaqom_instagram', sanitize_text_field( wp_unslash( $_POST['kojaqom_instagram'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_telegram', sanitize_text_field( wp_unslash( $_POST['kojaqom_telegram'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_eitaa', sanitize_text_field( wp_unslash( $_POST['kojaqom_eitaa'] ?? '' ) ) );
		update_post_meta( $post_id, '_kojaqom_whatsapp', sanitize_text_field( wp_unslash( $_POST['kojaqom_whatsapp'] ?? '' ) ) );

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
		update_post_meta( $post_id, '_kojaqom_promotion_expires_at', sanitize_text_field( wp_unslash( $_POST['kojaqom_promotion_expires_at'] ?? '' ) ) );

		// Save sanitized multi-image gallery IDs.
		$gal_raw = sanitize_text_field( wp_unslash( $_POST['kojaqom_gallery_ids'] ?? '' ) );
		$gal_ids = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $gal_raw ) ) ) ) );
		update_post_meta( $post_id, '_kojaqom_gallery_ids', implode( ',', $gal_ids ) );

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
