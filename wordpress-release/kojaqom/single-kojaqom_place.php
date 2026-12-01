<?php
/**
 * Single Place Detail Template (`kojaqom_place`) — 100% editable UI labels from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

while ( have_posts() ) :
	the_post();
	$pid        = get_the_ID();
	$address    = (string) get_post_meta( $pid, '_kojaqom_address', true );
	$phone      = (string) get_post_meta( $pid, '_kojaqom_phone', true );
	$website    = (string) get_post_meta( $pid, '_kojaqom_website', true );
	$instagram  = (string) get_post_meta( $pid, '_kojaqom_instagram', true );
	$telegram   = (string) get_post_meta( $pid, '_kojaqom_telegram', true );
	$whatsapp   = (string) get_post_meta( $pid, '_kojaqom_whatsapp', true );
	$eitaa      = (string) get_post_meta( $pid, '_kojaqom_eitaa', true );
	$lat        = (float) ( get_post_meta( $pid, '_kojaqom_lat', true ) ?: 34.6416 );
	$lng        = (float) ( get_post_meta( $pid, '_kojaqom_lng', true ) ?: 50.8789 );
	$rating     = (float) get_post_meta( $pid, '_kojaqom_rating', true );
	$price      = (string) get_post_meta( $pid, '_kojaqom_price_level', true );
	$is_promo   = (bool) get_post_meta( $pid, '_kojaqom_is_promoted', true );
	$owner_id   = (int) get_post_meta( $pid, '_kojaqom_owner_id', true );
	$hours_raw  = (string) get_post_meta( $pid, '_kojaqom_working_hours', true );
	$hours      = json_decode( $hours_raw, true );
	$open_now   = kojaqom_is_place_open_now( $pid );
	$cats       = get_the_terms( $pid, 'place_category' );
	$hoods      = get_the_terms( $pid, 'place_neighborhood' );
	$amenities  = get_the_terms( $pid, 'place_amenity' );
	$gal_raw    = (string) get_post_meta( $pid, '_kojaqom_gallery_ids', true );
	$gal_ids    = array_values( array_filter( array_map( 'absint', explode( ',', $gal_raw ) ) ) );

	global $wpdb;
	$branches       = array();
	$owner_verified = false;
	if ( $owner_id > 0 && function_exists( 'kojaqom_get_tables' ) ) {
		$t              = kojaqom_get_tables();
		$branches       = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['branches']} WHERE owner_id = %d AND status = 'active'", $owner_id ) );
		$owner_verified = ( 1 === (int) $wpdb->get_var( $wpdb->prepare( "SELECT verified FROM {$t['owners']} WHERE id = %d", $owner_id ) ) );
	}

	$day_labels = array(
		'saturday'  => 'شنبه',
		'sunday'    => 'یکشنبه',
		'monday'    => 'دوشنبه',
		'tuesday'   => 'سه‌شنبه',
		'wednesday' => 'چهارشنبه',
		'thursday'  => 'پنج‌شنبه',
		'friday'    => 'جمعه',
	);
	$closed_lbl = kojaqom_ui( 'place_detail', 'closed_day_label', 'تعطیل' );
	?>
	<article class="kq-section kq-container" data-kq-place-id="<?php echo esc_attr( (string) $pid ); ?>">
		<nav class="kq-breadcrumbs" aria-label="مسیر راهنما">
			<a href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_home', 'خانه' ) ); ?></a>
			<span>/</span>
			<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_places', 'مکان‌های قم' ) ); ?></a>
			<?php if ( is_array( $cats ) && ! empty( $cats ) ) : ?>
				<span>/</span>
				<a href="<?php echo esc_url( get_term_link( $cats[0] ) ); ?>"><?php echo esc_html( $cats[0]->name ); ?></a>
			<?php endif; ?>
			<span>/</span>
			<span aria-current="page"><?php the_title(); ?></span>
		</nav>

		<div class="kq-place-hero kq-card">
			<img class="kq-place-cover" src="<?php echo esc_url( kojaqom_get_card_image( $pid ) ); ?>" alt="<?php the_title_attribute(); ?>" />
			<div class="kq-place-hero-info">
				<div class="kq-badges">
					<?php if ( $is_promo ) : ?><span class="kq-badge kq-badge-amber"><?php echo esc_html( kojaqom_ui( 'place_detail', 'vip_badge', 'جایگاه ویژه VIP' ) ); ?></span><?php endif; ?>
					<span class="kq-badge <?php echo $open_now ? 'kq-badge-teal' : ''; ?>"><?php echo esc_html( $open_now ? kojaqom_ui( 'place_detail', 'open_badge', 'اکنون باز است' ) : kojaqom_ui( 'place_detail', 'closed_badge', 'بسته است' ) ); ?></span>
					<?php if ( $rating >= 1.0 ) : ?><span class="kq-badge">★ <?php echo esc_html( number_format( $rating, 1 ) ); ?></span><?php endif; ?>
					<?php if ( $price ) : ?><span class="kq-badge"><?php echo esc_html( kojaqom_price_label( $price ) ); ?></span><?php endif; ?>
				</div>

				<h1><?php the_title(); ?></h1>
				<p class="kq-muted"><?php echo esc_html( get_the_excerpt() ); ?></p>

				<div class="kq-meta-tags">
					<?php if ( is_array( $cats ) ) : foreach ( $cats as $c ) : ?>
						<a class="kq-tag" href="<?php echo esc_url( get_term_link( $c ) ); ?>"><?php echo esc_html( $c->name ); ?></a>
					<?php endforeach; endif; ?>
					<?php if ( is_array( $hoods ) ) : foreach ( $hoods as $h ) : ?>
						<a class="kq-tag" href="<?php echo esc_url( get_term_link( $h ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'neighborhood_prefix', 'محله' ) . ' ' . $h->name ); ?></a>
					<?php endforeach; endif; ?>
				</div>

				<div class="kq-action-row">
					<?php if ( $phone ) : ?>
						<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( 'tel:' . preg_replace( '/[^0-9+]/', '', $phone ) ); ?>" data-kq-track="phone" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'call_prefix', 'تماس:' ) . ' ' . $phone ); ?></a>
					<?php endif; ?>
					<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://neshan.org/maps/routing/car/destination/' . $lat . ',' . $lng ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'neshan_btn', 'مسیریابی نشان' ) ); ?></a>
					<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://balad.ir/directions/driving?destination=' . $lng . ',' . $lat ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'balad_btn', 'مسیریابی بلد' ) ); ?></a>
					<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://www.google.com/maps/dir/?api=1&destination=' . $lat . ',' . $lng ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'directions_btn', 'مسیریابی نقشه' ) ); ?></a>
					<?php $bm_lbl = kojaqom_ui( 'place_detail', 'bookmark_btn', 'نشان کردن' ); ?>
					<button type="button" class="kq-btn kq-btn-outline" data-kq-bookmark-btn="<?php echo esc_attr( (string) $pid ); ?>" data-label-add="<?php echo esc_attr( $bm_lbl ); ?>"><?php echo esc_html( $bm_lbl ); ?></button>
					<button type="button" class="kq-btn kq-btn-outline" data-kq-share-btn data-share-title="<?php the_title_attribute(); ?>" data-share-url="<?php echo esc_url( get_permalink( $pid ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'share_btn', 'اشتراک‌گذاری' ) ); ?></button>
				</div>
				<div class="kq-action-row kq-action-row-secondary">
					<button type="button" class="kq-btn kq-btn-outline" data-kq-open-report><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_btn', 'گزارش خطا / اصلاح' ) ); ?></button>
					<?php if ( $owner_id > 0 && $owner_verified && function_exists( 'kojaqom_get_page_url' ) ) : ?>
						<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( add_query_arg( 'owner_id', $owner_id, kojaqom_get_page_url( 'brands', 'brands' ) ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'brand_profile_btn', 'صفحه رسمی برند' ) ); ?></a>
					<?php elseif ( 0 === $owner_id ) : ?>
						<button type="button" class="kq-btn kq-btn-outline" data-kq-open-claim><?php echo esc_html( kojaqom_ui( 'place_detail', 'claim_btn', 'ثبت مالکیت این کسب‌وکار' ) ); ?></button>
					<?php endif; ?>
				</div>
			</div>
		</div>

		<div class="kq-place-layout">
			<div class="kq-place-main">
				<section class="kq-card">
					<h2><?php echo esc_html( kojaqom_ui( 'place_detail', 'about_heading', 'معرفی و توضیحات' ) ); ?></h2>
					<div class="kq-prose"><?php the_content(); ?></div>

					<?php if ( is_array( $amenities ) && ! empty( $amenities ) ) : ?>
						<h3 style="margin-top:1.5rem;"><?php echo esc_html( kojaqom_ui( 'place_detail', 'amenities_heading', 'امکانات و ویژگی‌ها' ) ); ?></h3>
						<div class="kq-meta-tags">
							<?php foreach ( $amenities as $am ) : ?>
								<span class="kq-tag">✓ <?php echo esc_html( $am->name ); ?></span>
							<?php endforeach; ?>
						</div>
					<?php endif; ?>
				</section>

				<?php if ( ! empty( $gal_ids ) ) : ?>
					<section class="kq-card">
						<h2><?php echo esc_html( kojaqom_ui( 'place_detail', 'gallery_heading', 'گالری تصاویر مکان' ) ); ?></h2>
						<div class="kq-gallery-grid">
							<?php foreach ( $gal_ids as $att_id ) :
								$thumb_url = wp_get_attachment_image_url( $att_id, 'medium_large' );
								$full_url  = wp_get_attachment_image_url( $att_id, 'full' );
								if ( ! $thumb_url ) {
									continue;
								}
								?>
								<button type="button" class="kq-gallery-item" data-kq-lightbox="<?php echo esc_url( $full_url ?: $thumb_url ); ?>">
									<img src="<?php echo esc_url( $thumb_url ); ?>" alt="<?php the_title_attribute(); ?>" loading="lazy" />
								</button>
							<?php endforeach; ?>
						</div>
					</section>
				<?php endif; ?>

				<?php if ( ! empty( $branches ) ) : ?>
					<section class="kq-card">
						<h2><?php echo esc_html( kojaqom_ui( 'place_detail', 'branches_heading', 'شعب فعال این برند' ) ); ?></h2>
						<ul class="kq-simple-list">
							<?php foreach ( $branches as $br ) : ?>
								<li>
									<strong><?php echo esc_html( $br->title ); ?></strong>
									<span><?php echo esc_html( $br->address ); ?></span>
									<?php if ( $br->phone ) : ?><span dir="ltr"><?php echo esc_html( $br->phone ); ?></span><?php endif; ?>
								</li>
							<?php endforeach; ?>
						</ul>
					</section>
				<?php endif; ?>

				<section class="kq-card">
					<h2><?php echo esc_html( kojaqom_ui( 'place_detail', 'reviews_heading', 'نظرات کاربران و پاسخ رسمی مالک' ) ); ?></h2>
					<?php
					if ( function_exists( 'kojaqom_render_place_reviews' ) ) {
						kojaqom_render_place_reviews( $pid );
					}
					if ( comments_open() ) {
						comment_form(
							array(
								'title_reply'   => esc_html( kojaqom_ui( 'place_detail', 'review_form_title', 'ثبت دیدگاه و امتیاز شما' ) ),
								'label_submit'  => esc_html( kojaqom_ui( 'place_detail', 'review_submit_btn', 'ارسال دیدگاه' ) ),
								'comment_field' => '<p><label for="kojaqom_rating">امتیاز شما (۱ تا ۵):</label> <select id="kojaqom_rating" name="kojaqom_rating" class="kq-select"><option value="5">۵ - عالی</option><option value="4">۴ - خوب</option><option value="3">۳ - متوسط</option><option value="2">۲ - ضعیف</option><option value="1">۱ - بسیار ضعیف</option></select></p><p><label for="comment">متن دیدگاه</label><textarea id="comment" name="comment" rows="4" class="kq-input" required></textarea></p>',
							)
						);
					}
					?>
				</section>
			</div>

			<aside class="kq-place-sidebar">
				<div class="kq-card">
					<h3><?php echo esc_html( kojaqom_ui( 'place_detail', 'map_heading', 'موقعیت روی نقشه قم' ) ); ?></h3>
					<p class="kq-muted"><?php echo esc_html( $address ); ?></p>
					<div id="kojaqom-single-map" class="kq-map-canvas" style="height:240px;" data-lat="<?php echo esc_attr( (string) $lat ); ?>" data-lng="<?php echo esc_attr( (string) $lng ); ?>" data-title="<?php the_title_attribute(); ?>"></div>
				</div>

				<?php if ( is_array( $hours ) && ! empty( $hours ) ) : ?>
					<div class="kq-card">
						<h3><?php echo esc_html( kojaqom_ui( 'place_detail', 'hours_heading', 'ساعات کاری هفته' ) ); ?></h3>
						<ul class="kq-hours-list">
							<?php foreach ( $day_labels as $dkey => $dlabel ) : ?>
								<?php $d = $hours[ $dkey ] ?? null; ?>
								<li>
									<span><?php echo esc_html( $dlabel ); ?></span>
									<strong dir="ltr">
										<?php echo ( is_array( $d ) && empty( $d['closed'] ) ) ? esc_html( ( $d['open'] ?? '' ) . ' - ' . ( $d['close'] ?? '' ) ) : esc_html( $closed_lbl ); ?>
									</strong>
								</li>
							<?php endforeach; ?>
						</ul>
					</div>
				<?php endif; ?>

				<?php if ( $website || $instagram || $telegram || $whatsapp || $eitaa ) : ?>
					<div class="kq-card">
						<h3><?php echo esc_html( kojaqom_ui( 'place_detail', 'socials_heading', 'راه‌های ارتباطی آنلاین' ) ); ?></h3>
						<div class="kq-socials">
							<?php if ( $website ) : ?><a href="<?php echo esc_url( $website ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>">وب‌سایت رسمی</a><?php endif; ?>
							<?php if ( $instagram ) : ?><a href="<?php echo esc_url( 'https://instagram.com/' . ltrim( $instagram, '@' ) ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'social_instagram_label', 'اینستاگرام' ) ); ?></a><?php endif; ?>
							<?php if ( $telegram ) : ?><a href="<?php echo esc_url( 'https://t.me/' . ltrim( $telegram, '@' ) ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'social_telegram_label', 'تلگرام' ) ); ?></a><?php endif; ?>
							<?php if ( $whatsapp ) : ?><a href="<?php echo esc_url( 'https://wa.me/' . preg_replace( '/\D+/', '', $whatsapp ) ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>">واتساپ</a><?php endif; ?>
							<?php if ( $eitaa ) : ?><a href="<?php echo esc_url( 'https://eitaa.com/' . ltrim( $eitaa, '@' ) ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'social_eitaa_label', 'کانال ایتا' ) ); ?></a><?php endif; ?>
						</div>
					</div>
				<?php endif; ?>

				<div class="kq-card">
					<h3><?php echo esc_html( kojaqom_ui( 'place_detail', 'nearby_heading', 'مکان‌های نزدیک به این نقطه' ) ); ?></h3>
					<ul class="kq-simple-list" id="kq-nearby-list" data-nearby-for="<?php echo esc_attr( (string) $pid ); ?>">
						<li class="kq-muted"><?php echo esc_html( kojaqom_ui( 'place_detail', 'nearby_loading', 'در حال محاسبه مکان‌های مجاور...' ) ); ?></li>
					</ul>
				</div>
			</aside>
		</div>

		<!-- Error Report Modal -->
		<div class="kq-modal" id="kq-report-modal" hidden>
			<div class="kq-modal-box">
				<h3><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_modal_title', 'گزارش خطا یا پیشنهاد اصلاح اطلاعات' ) ); ?></h3>
				<form data-kq-report-form>
					<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
					<input type="hidden" name="place_id" value="<?php echo esc_attr( (string) $pid ); ?>" />
					<div class="kq-field">
						<label>موضوع خطا</label>
						<select name="reason" class="kq-select">
							<option value="تغییر شماره تماس یا آدرس">تغییر شماره تماس یا آدرس</option>
							<option value="تغییر ساعات کاری">تغییر ساعات کاری</option>
							<option value="مکان تعطیل شده است">مکان تعطیل شده است</option>
							<option value="سایر موارد">سایر موارد</option>
						</select>
					</div>
					<div class="kq-field">
						<label>توضیحات اصلاحی</label>
						<textarea name="details" rows="3" class="kq-input" required></textarea>
					</div>
					<?php if ( function_exists( 'kojaqom_render_turnstile_widget' ) ) { kojaqom_render_turnstile_widget(); } ?>
					<div class="kq-action-row">
						<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_submit_btn', 'ارسال گزارش' ) ); ?></button>
						<button type="button" class="kq-btn kq-btn-outline" data-kq-close-report><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_close_btn', 'بستن' ) ); ?></button>
					</div>
					<div class="kq-form-status" data-kq-form-status></div>
				</form>
			</div>
		</div>
		<?php if ( 0 === $owner_id ) : ?>
			<!-- Claim Business Ownership Modal -->
			<div class="kq-modal" id="kq-claim-modal" hidden>
				<div class="kq-modal-box">
					<h3><?php echo esc_html( kojaqom_ui( 'place_detail', 'claim_modal_title', 'درخواست احراز و ثبت مالکیت کسب‌وکار' ) ); ?></h3>
					<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'place_detail', 'claim_modal_desc', 'اگر مالک یا مدیر این مجموعه هستید، مشخصات خود را ثبت کنید تا پس از احراز هویت، پنل مدیریت اختصاصی برای شما فعال شود.' ) ); ?></p>
					<form data-kq-claim-form>
						<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
						<input type="hidden" name="place_id" value="<?php echo esc_attr( (string) $pid ); ?>" />
						<div class="kq-field">
							<label>نام و نام خانوادگی مالک / مدیر *</label>
							<input type="text" name="owner_name" class="kq-input" required />
						</div>
						<div class="kq-field">
							<label>شماره تماس جهت احراز هویت *</label>
							<input type="tel" name="phone" dir="ltr" class="kq-input" placeholder="0912xxxxxxx" required />
						</div>
						<div class="kq-field">
							<label>توضیحات یا شماره جواز / لینک رسمی (اختیاری)</label>
							<textarea name="notes" rows="3" class="kq-input"></textarea>
						</div>
						<?php if ( function_exists( 'kojaqom_render_turnstile_widget' ) ) { kojaqom_render_turnstile_widget(); } ?>
						<div class="kq-action-row">
							<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( kojaqom_ui( 'place_detail', 'claim_submit_btn', 'ارسال درخواست مالکیت' ) ); ?></button>
							<button type="button" class="kq-btn kq-btn-outline" data-kq-close-claim><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_close_btn', 'بستن' ) ); ?></button>
						</div>
						<div class="kq-form-status" data-kq-form-status></div>
					</form>
				</div>
			</div>
		<?php endif; ?>
		<!-- Lightbox Modal for Place Gallery -->
		<div class="kq-modal" id="kq-lightbox-modal" hidden>
			<div class="kq-lightbox-box">
				<button type="button" class="kq-btn kq-btn-outline kq-lightbox-close" data-kq-close-lightbox>بستن ×</button>
				<img id="kq-lightbox-img" src="" alt="" />
			</div>
		</div>
	</article>
	<?php
endwhile;

get_footer();
