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
	$pid           = get_the_ID();
	$is_blocked_pl = function_exists( 'kojaqom_is_place_blocked' ) && kojaqom_is_place_blocked( $pid );
	$vis_status    = function_exists( 'kojaqom_get_place_visibility_status' ) ? kojaqom_get_place_visibility_status( $pid ) : 'public';
	$vis_notice    = trim( (string) get_post_meta( $pid, '_kojaqom_visibility_notice', true ) );
	$hidden_until  = trim( (string) get_post_meta( $pid, '_kojaqom_hidden_until', true ) );
	$is_staff_crm  = current_user_can( 'kojaqom_access_crm' );
	if ( ( $is_blocked_pl || 'public' !== $vis_status ) && ! $is_staff_crm ) :
		$badge_cls = ( $is_blocked_pl || 'page_blocked' === $vis_status ) ? 'kq-badge-danger' : 'kq-badge-amber';
		if ( $is_blocked_pl ) {
			$unavail_badge = 'موقتاً غیرفعال';
			$unavail_title = 'این کسب‌وکار در حال حاضر در دسترس نیست';
			$unavail_desc  = 'نمایش عمومی صفحه این کسب‌وکار توسط مدیریت سامانه موقتاً متوقف شده است.';
		} elseif ( 'page_blocked' === $vis_status ) {
			$unavail_badge = '⛔ صفحه نمایشی مسدود';
			$unavail_title = 'صفحه نمایشی این کسب‌وکار مسدود شده است';
			$unavail_desc  = '' !== $vis_notice ? $vis_notice : 'دسترسی عمومی به صفحه نمایشی این کسب‌وکار توسط مدیریت سامانه محدود شده است.';
		} else {
			$unavail_badge = '👁 مخفی موقت';
			$unavail_title = 'این کسب‌وکار موقتاً از نمایش عمومی مخفی شده است';
			$until_label   = '' !== $hidden_until ? ( ' (تاریخ بازگشت برنامه‌ریزی‌شده: ' . ( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( $hidden_until ) : $hidden_until ) . ')' ) : '';
			$unavail_desc  = ( '' !== $vis_notice ? $vis_notice : 'صفحه این کسب‌وکار به‌صورت موقت توسط مدیریت سامانه مخفی شده و به‌زودی مجدداً در دسترس قرار می‌گیرد.' ) . $until_label;
		}
		?>
		<section class="kq-section kq-container">
			<div class="kq-card" style="max-width:680px;margin:2rem auto;text-align:center;">
				<span class="kq-badge <?php echo esc_attr( $badge_cls ); ?>"><?php echo esc_html( $unavail_badge ); ?></span>
				<h1 style="margin:0.75rem 0 0.45rem;font-size:1.45rem;"><?php echo esc_html( $unavail_title ); ?></h1>
				<p class="kq-muted" style="margin:0 0 1.25rem;"><?php echo esc_html( $unavail_desc ); ?></p>
				<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/' ) ); ?>">بازگشت به کاوش کسب‌وکارهای قم</a>
			</div>
		</section>
		<?php
		continue;
	endif;
	$staff_blk_info = $is_blocked_pl && function_exists( 'kojaqom_get_place_confidential_block_info' )
		? kojaqom_get_place_confidential_block_info( $pid )
		: null;
	$place_type     = (string) ( get_post_meta( $pid, '_kojaqom_place_type', true ) ?: 'business' );
	$is_online      = ( 'online_business' === $place_type );
	$delivery_scope = (string) get_post_meta( $pid, '_kojaqom_delivery_scope', true );
	$address        = (string) get_post_meta( $pid, '_kojaqom_address', true );
	$phone          = (string) get_post_meta( $pid, '_kojaqom_phone', true );
	$website        = (string) get_post_meta( $pid, '_kojaqom_website', true );
	$instagram      = (string) get_post_meta( $pid, '_kojaqom_instagram', true );
	$telegram       = (string) get_post_meta( $pid, '_kojaqom_telegram', true );
	$whatsapp       = (string) get_post_meta( $pid, '_kojaqom_whatsapp', true );
	$eitaa          = (string) get_post_meta( $pid, '_kojaqom_eitaa', true );
	$lat            = (float) ( get_post_meta( $pid, '_kojaqom_lat', true ) ?: 34.6416 );
	$lng            = (float) ( get_post_meta( $pid, '_kojaqom_lng', true ) ?: 50.8789 );
	$rating         = (float) get_post_meta( $pid, '_kojaqom_rating', true );
	$price          = (string) get_post_meta( $pid, '_kojaqom_price_level', true );
	$is_promo       = (bool) get_post_meta( $pid, '_kojaqom_is_promoted', true );
	$owner_id       = (int) get_post_meta( $pid, '_kojaqom_owner_id', true );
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
	$closed_lbl   = kojaqom_ui( 'place_detail', 'closed_day_label', 'تعطیل' );
	$place_ticks  = function_exists( 'kojaqom_get_place_ticks' ) ? kojaqom_get_place_ticks( $pid ) : array( 'blue' => false, 'gold' => false );
	$ticks_lg      = function_exists( 'kojaqom_render_place_ticks_html' ) ? kojaqom_render_place_ticks_html( $pid, 'lg' ) : '';
	$place_offers  = function_exists( 'kojaqom_get_active_offers_for_place' ) ? kojaqom_get_active_offers_for_place( $pid, 5 ) : array();
	$related_blogs = function_exists( 'kojaqom_get_related_blog_posts' ) ? kojaqom_get_related_blog_posts( $pid ) : array();
	?>
	<article class="kq-section kq-container" data-kq-place-id="<?php echo esc_attr( (string) $pid ); ?>">
		<?php if ( is_array( $staff_blk_info ) ) : ?>
			<div class="kq-card kq-lock-banner" style="margin-bottom:1.15rem;">
				<div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;">
					<strong style="color:#991b1b;">🔒 پیش‌نمایش اختصاصی ادمین/اپراتور: این کسب‌وکار مسدود (بلاک) است و برای عموم نمایش داده نمی‌شود</strong>
					<a class="kq-btn kq-btn-outline" style="padding:0.35rem 0.75rem;font-size:0.82rem;" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-owners&blocked=1' ) ); ?>">مدیریت در CRM ←</a>
				</div>
				<p style="margin:0.5rem 0 0;color:#450a0a;white-space:pre-line;">
					<strong>پیام محرمانه تخلف:</strong>
					<?php echo esc_html( '' !== (string) ( $staff_blk_info['note'] ?? '' ) ? (string) $staff_blk_info['note'] : 'توضیح محرمانه‌ای ثبت نشده است.' ); ?>
				</p>
			</div>
		<?php elseif ( $is_staff_crm && 'public' !== $vis_status ) : ?>
			<div class="kq-card <?php echo 'page_blocked' === $vis_status ? 'kq-lock-banner' : 'kq-alert-warn'; ?>" style="margin-bottom:1.15rem;">
				<div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;">
					<strong>
						<?php if ( 'page_blocked' === $vis_status ) : ?>
							⛔ پیش‌نمایش اختصاصی ادمین/اپراتور: صفحه نمایشی این کسب‌وکار مسدود است (پنل مالک همچنان باز است)
						<?php else : ?>
							👁 پیش‌نمایش اختصاصی ادمین/اپراتور: این کسب‌وکار موقتاً از نمایش عمومی مخفی است<?php echo '' !== $hidden_until ? ' (تا ' . esc_html( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( $hidden_until ) : $hidden_until ) . ')' : ''; ?>
						<?php endif; ?>
					</strong>
					<a class="kq-btn kq-btn-outline" style="padding:0.35rem 0.75rem;font-size:0.82rem;" href="<?php echo esc_url( get_edit_post_link( $pid ) ?: admin_url( 'edit.php?post_type=kojaqom_place' ) ); ?>">تغییر وضعیت نمایش ←</a>
				</div>
				<?php if ( '' !== $vis_notice ) : ?>
					<p style="margin:0.45rem 0 0;"><strong>پیام نمایشی:</strong> <?php echo esc_html( $vis_notice ); ?></p>
				<?php endif; ?>
			</div>
		<?php endif; ?>
		<nav class="kq-breadcrumbs" aria-label="مسیر راهنما">
			<a href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_home', 'خانه' ) ); ?></a>
			<span>/</span>
			<?php if ( $is_online ) : ?>
				<a href="<?php echo esc_url( function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'online_businesses', 'online-businesses' ) : home_url( '/online-businesses/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_online_businesses', 'کسب‌وکارهای آنلاین قم' ) ); ?></a>
			<?php else : ?>
				<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_places', 'مکان‌های قم' ) ); ?></a>
			<?php endif; ?>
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
					<?php if ( $is_online ) : ?><span class="kq-badge kq-badge-indigo"><?php echo esc_html( kojaqom_ui( 'explore', 'type_online', 'کسب‌وکار آنلاین قم' ) ); ?></span><?php endif; ?>
					<?php if ( '' !== $delivery_scope && function_exists( 'kojaqom_label' ) ) : ?><span class="kq-badge"><?php echo esc_html( kojaqom_label( 'delivery_scope', $delivery_scope ) ); ?></span><?php endif; ?>
					<span class="kq-badge <?php echo $open_now ? 'kq-badge-teal' : ''; ?>"><?php echo esc_html( $open_now ? kojaqom_ui( 'place_detail', 'open_badge', 'اکنون باز است' ) : kojaqom_ui( 'place_detail', 'closed_badge', 'بسته است' ) ); ?></span>
					<?php if ( $rating >= 1.0 ) : ?><span class="kq-badge">★ <?php echo esc_html( number_format( $rating, 1 ) ); ?></span><?php endif; ?>
					<?php if ( $price ) : ?><span class="kq-badge"><?php echo esc_html( kojaqom_price_label( $price ) ); ?></span><?php endif; ?>
				</div>

				<h1 class="kq-title-with-ticks"><?php the_title(); ?><?php echo $ticks_lg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></h1>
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
					<?php if ( $is_online ) : ?>
						<?php if ( $website ) : ?>
							<a class="kq-btn kq-btn-primary" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( $website ); ?>" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>">ورود به فروشگاه اینترنتی ↗</a>
						<?php endif; ?>
						<?php if ( $instagram ) : ?>
							<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://instagram.com/' . ltrim( $instagram, '@' ) ); ?>" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>">اینستاگرام</a>
						<?php endif; ?>
						<?php if ( $eitaa ) : ?>
							<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://eitaa.com/' . ltrim( $eitaa, '@' ) ); ?>" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>">کانال ایتا</a>
						<?php endif; ?>
						<?php if ( $telegram ) : ?>
							<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://t.me/' . ltrim( $telegram, '@' ) ); ?>" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>">تلگرام</a>
						<?php endif; ?>
					<?php else : ?>
						<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://neshan.org/maps/routing/car/destination/' . $lat . ',' . $lng ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'neshan_btn', 'مسیریابی نشان' ) ); ?></a>
						<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://balad.ir/directions/driving?destination=' . $lng . ',' . $lat ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'balad_btn', 'مسیریابی بلد' ) ); ?></a>
						<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://www.google.com/maps/dir/?api=1&destination=' . $lat . ',' . $lng ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'directions_btn', 'مسیریابی نقشه' ) ); ?></a>
					<?php endif; ?>
					<?php $bm_lbl = kojaqom_ui( 'place_detail', 'bookmark_btn', 'نشان کردن' ); ?>
					<button type="button" class="kq-btn kq-btn-outline" data-kq-bookmark-btn="<?php echo esc_attr( (string) $pid ); ?>" data-label-add="<?php echo esc_attr( $bm_lbl ); ?>"><?php echo esc_html( $bm_lbl ); ?></button>
					<button type="button" class="kq-btn kq-btn-outline" data-kq-share-btn data-share-title="<?php the_title_attribute(); ?>" data-share-url="<?php echo esc_url( get_permalink( $pid ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'share_btn', 'اشتراک‌گذاری' ) ); ?></button>
				</div>
				<div class="kq-action-row kq-action-row-secondary">
					<?php if ( ! $is_blocked_pl && 'public' === $vis_status ) : ?>
						<button type="button" class="kq-btn kq-btn-outline" data-kq-open-report title="ارسال پیشنهاد اصلاح شماره تماس، آدرس یا ساعات کاری"><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_btn', 'اصلاح اطلاعات (آدرس/تلفن)' ) ); ?></button>
						<?php
						$violation_ticket_base = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'user_tickets', 'user-tickets' ) : home_url( '/user-tickets/' );
						$violation_ticket_url  = add_query_arg( 'report_place', $pid, $violation_ticket_base );
						?>
						<a class="kq-btn kq-btn-danger-outline" data-kq-report-violation-btn href="<?php echo esc_url( $violation_ticket_url ); ?>" title="ثبت گزارش تخلف رسمی کسب‌وکار (نیازمند ورود به حساب کاربری)">⚠ <?php echo esc_html( kojaqom_ui( 'place_detail', 'violation_report_btn', 'گزارش تخلف کسب‌وکار' ) ); ?></a>
					<?php endif; ?>
					<?php if ( $owner_id > 0 && $owner_verified && function_exists( 'kojaqom_get_page_url' ) ) : ?>
						<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( add_query_arg( 'owner_id', $owner_id, kojaqom_get_page_url( 'brands', 'brands' ) ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'brand_profile_btn', 'صفحه رسمی برند' ) ); ?></a>
					<?php elseif ( 0 === $owner_id && ! $is_blocked_pl && 'public' === $vis_status ) : ?>
						<button type="button" class="kq-btn kq-btn-outline" data-kq-open-claim><?php echo esc_html( kojaqom_ui( 'place_detail', 'claim_btn', 'ثبت مالکیت این کسب‌وکار' ) ); ?></button>
					<?php endif; ?>
				</div>
			</div>
		</div>

		<div class="kq-place-layout">
			<div class="kq-place-main">
				<?php if ( ! empty( $place_offers ) ) : ?>
					<section class="kq-card kq-place-offers-box">
						<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.85rem;">
							<h2 style="margin:0;">🏷 تخفیف‌ها و کدهای تخفیف فعال این کسب‌وکار</h2>
							<?php if ( function_exists( 'kojaqom_get_page_url' ) ) : ?>
								<a class="kq-link" style="font-size:0.85rem;" href="<?php echo esc_url( kojaqom_get_page_url( 'offers', 'special-offers' ) ); ?>">همه تخفیف‌های قم ←</a>
							<?php endif; ?>
						</div>
						<div class="kq-place-offers-list">
							<?php
							$poff_now_ts = current_time( 'timestamp' );
							foreach ( $place_offers as $poff ) :
								$poff_exp    = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $poff->expires_at ) : substr( (string) $poff->expires_at, 0, 10 );
								$poff_exp_ts = strtotime( (string) $poff->expires_at );
								$poff_soon   = $poff_exp_ts && ( $poff_exp_ts - $poff_now_ts ) <= 2 * DAY_IN_SECONDS;
								?>
								<div class="kq-offer-inline-item">
									<div>
										<div style="display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;margin-bottom:0.35rem;">
											<span class="kq-badge kq-badge-rose"><?php echo esc_html( (string) $poff->discount_label ); ?></span>
											<?php if ( function_exists( 'kojaqom_label' ) ) : ?>
												<span class="kq-badge"><?php echo esc_html( kojaqom_label( 'offer_scope', (string) $poff->offer_scope ) ); ?></span>
											<?php endif; ?>
											<?php if ( $poff_soon ) : ?>
												<span class="kq-badge kq-badge-amber">⏳ رو به اتمام</span>
											<?php endif; ?>
											<span class="kq-muted" style="font-size:0.8rem;">اعتبار تا <?php echo esc_html( $poff_exp ); ?></span>
										</div>
										<strong style="display:block;font-size:1rem;"><?php echo esc_html( (string) $poff->title ); ?></strong>
										<?php if ( '' !== trim( (string) $poff->description ) ) : ?>
											<p class="kq-muted" style="margin:0.25rem 0 0;font-size:0.86rem;"><?php echo esc_html( (string) $poff->description ); ?></p>
										<?php endif; ?>
									</div>
									<?php if ( '' !== trim( (string) $poff->coupon_code ) ) : ?>
										<div class="kq-coupon-box" style="margin-top:0;">
											<code class="kq-coupon-code" dir="ltr"><?php echo esc_html( (string) $poff->coupon_code ); ?></code>
											<button type="button" class="kq-btn kq-btn-primary" style="padding:0.4rem 0.8rem;font-size:0.82rem;" data-kq-copy-coupon="<?php echo esc_attr( (string) $poff->coupon_code ); ?>" data-offer-id="<?php echo esc_attr( (string) $poff->id ); ?>">کپی کد</button>
										</div>
									<?php endif; ?>
								</div>
							<?php endforeach; ?>
						</div>
					</section>
				<?php endif; ?>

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

				<?php if ( ! empty( $related_blogs ) ) : ?>
					<section class="kq-card kq-related-articles-box">
						<h2>مطالب و مقالات مرتبط در وبلاگ و مجله</h2>
						<div class="kq-related-articles-grid">
							<?php foreach ( $related_blogs as $rbp ) :
								$rb_img  = function_exists( 'kojaqom_get_card_image' ) ? kojaqom_get_card_image( (int) $rbp->ID ) : '';
								$rb_date = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $rbp->post_date ) : get_the_date( '', $rbp );
								$rb_type = 'kojaqom_article' === $rbp->post_type ? 'مجله شهری' : 'وبلاگ';
								$rb_exc  = wp_trim_words( wp_strip_all_tags( (string) ( $rbp->post_excerpt ?: $rbp->post_content ) ), 18, '...' );
								?>
								<article class="kq-related-article-card">
									<?php if ( $rb_img ) : ?>
										<a href="<?php echo esc_url( get_permalink( $rbp ) ); ?>" class="kq-related-article-thumb">
											<img src="<?php echo esc_url( $rb_img ); ?>" alt="<?php echo esc_attr( get_the_title( $rbp ) ); ?>" loading="lazy" />
										</a>
									<?php endif; ?>
									<div class="kq-related-article-body">
										<div style="display:flex;gap:0.4rem;align-items:center;flex-wrap:wrap;margin-bottom:0.3rem;">
											<span class="kq-badge kq-badge-teal"><?php echo esc_html( $rb_type ); ?></span>
											<small class="kq-muted"><?php echo esc_html( $rb_date ); ?></small>
										</div>
										<h3 style="margin:0 0 0.35rem;font-size:1rem;">
											<a href="<?php echo esc_url( get_permalink( $rbp ) ); ?>"><?php echo esc_html( get_the_title( $rbp ) ); ?></a>
										</h3>
										<?php if ( '' !== $rb_exc ) : ?>
											<p class="kq-muted" style="margin:0 0 0.5rem;font-size:0.84rem;"><?php echo esc_html( $rb_exc ); ?></p>
										<?php endif; ?>
										<a class="kq-link" style="font-size:0.84rem;" href="<?php echo esc_url( get_permalink( $rbp ) ); ?>">مطالعه مطلب ←</a>
									</div>
								</article>
							<?php endforeach; ?>
						</div>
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
				<?php if ( $is_online ) :
					$clean_online_addr = trim( $address );
					if ( 'فعالیت آنلاین در شهر قم' === $clean_online_addr ) {
						$clean_online_addr = '';
					}
					$has_online_map = '' !== $clean_online_addr && '1' === (string) get_post_meta( $pid, '_kojaqom_has_physical_address', true ) && $lat && $lng;
					?>
					<div class="kq-card">
						<h3>نحوه سفارش و ارسال آنلاین</h3>
						<p><span class="kq-badge kq-badge-indigo">کسب‌وکار آنلاین قم</span></p>
						<?php if ( '' !== $delivery_scope && function_exists( 'kojaqom_label' ) ) : ?>
							<p><strong>محدوده ارائه خدمت:</strong> <?php echo esc_html( kojaqom_label( 'delivery_scope', $delivery_scope ) ); ?></p>
						<?php endif; ?>
						<?php if ( '' !== $clean_online_addr ) : ?>
							<div style="margin-top:0.85rem;padding-top:0.85rem;border-top:1px dashed var(--kq-border);">
								<strong style="display:block;margin-bottom:0.35rem;">آدرس حضوری / محل تحویل:</strong>
								<p class="kq-muted" style="margin:0 0 0.65rem;"><?php echo esc_html( $clean_online_addr ); ?></p>
								<?php if ( $has_online_map ) : ?>
									<div id="kojaqom-single-map" class="kq-map-canvas" style="height:210px;margin-bottom:0.65rem;" data-lat="<?php echo esc_attr( (string) $lat ); ?>" data-lng="<?php echo esc_attr( (string) $lng ); ?>" data-title="<?php the_title_attribute(); ?>"></div>
									<div class="kq-action-row" style="margin-top:0;">
										<a class="kq-btn kq-btn-outline" style="font-size:0.82rem;padding:0.4rem 0.7rem;" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://neshan.org/maps/routing/car/destination/' . $lat . ',' . $lng ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'neshan_btn', 'مسیریابی نشان' ) ); ?></a>
										<a class="kq-btn kq-btn-outline" style="font-size:0.82rem;padding:0.4rem 0.7rem;" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://balad.ir/directions/driving?destination=' . $lng . ',' . $lat ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'balad_btn', 'مسیریابی بلد' ) ); ?></a>
										<a class="kq-btn kq-btn-outline" style="font-size:0.82rem;padding:0.4rem 0.7rem;" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://www.google.com/maps/dir/?api=1&destination=' . $lat . ',' . $lng ); ?>" data-kq-track="map" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'directions_btn', 'مسیریابی نقشه' ) ); ?></a>
									</div>
								<?php endif; ?>
							</div>
						<?php endif; ?>
					</div>
				<?php else : ?>
					<div class="kq-card">
						<h3><?php echo esc_html( kojaqom_ui( 'place_detail', 'map_heading', 'موقعیت روی نقشه قم' ) ); ?></h3>
						<p class="kq-muted"><?php echo esc_html( $address ); ?></p>
						<div id="kojaqom-single-map" class="kq-map-canvas" style="height:240px;" data-lat="<?php echo esc_attr( (string) $lat ); ?>" data-lng="<?php echo esc_attr( (string) $lng ); ?>" data-title="<?php the_title_attribute(); ?>"></div>
					</div>
				<?php endif; ?>

				<?php if ( is_array( $hours ) && ! empty( $hours ) ) : ?>
					<div class="kq-card">
						<h3><?php echo esc_html( $is_online ? 'ساعات پاسخگویی و ثبت سفارش' : kojaqom_ui( 'place_detail', 'hours_heading', 'ساعات کاری هفته' ) ); ?></h3>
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

				<?php
				// For online businesses, website/instagram/eitaa/telegram are already primary hero buttons; only show sidebar social box when WhatsApp is set (or for physical places).
				$show_sidebar_socials = $is_online ? ( '' !== trim( $whatsapp ) ) : ( $website || $instagram || $telegram || $whatsapp || $eitaa );
				if ( $show_sidebar_socials ) :
					?>
					<div class="kq-card">
						<h3><?php echo esc_html( $is_online ? 'ارتباط مستقیم واتساپ' : kojaqom_ui( 'place_detail', 'socials_heading', 'راه‌های ارتباطی آنلاین' ) ); ?></h3>
						<div class="kq-socials">
							<?php if ( ! $is_online && $website ) : ?><a href="<?php echo esc_url( $website ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>">وب‌سایت رسمی</a><?php endif; ?>
							<?php if ( ! $is_online && $instagram ) : ?><a href="<?php echo esc_url( 'https://instagram.com/' . ltrim( $instagram, '@' ) ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'social_instagram_label', 'اینستاگرام' ) ); ?></a><?php endif; ?>
							<?php if ( ! $is_online && $telegram ) : ?><a href="<?php echo esc_url( 'https://t.me/' . ltrim( $telegram, '@' ) ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'social_telegram_label', 'تلگرام' ) ); ?></a><?php endif; ?>
							<?php if ( $whatsapp ) : ?><a href="<?php echo esc_url( 'https://wa.me/' . preg_replace( '/\D+/', '', $whatsapp ) ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>">واتساپ</a><?php endif; ?>
							<?php if ( ! $is_online && $eitaa ) : ?><a href="<?php echo esc_url( 'https://eitaa.com/' . ltrim( $eitaa, '@' ) ); ?>" target="_blank" rel="noopener noreferrer" data-kq-track="social" data-place-id="<?php echo esc_attr( (string) $pid ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'social_eitaa_label', 'کانال ایتا' ) ); ?></a><?php endif; ?>
						</div>
					</div>
				<?php endif; ?>

				<?php if ( ! $is_online ) : ?>
					<div class="kq-card">
						<h3><?php echo esc_html( kojaqom_ui( 'place_detail', 'nearby_heading', 'مکان‌های نزدیک به این نقطه' ) ); ?></h3>
						<ul class="kq-simple-list" id="kq-nearby-list" data-nearby-for="<?php echo esc_attr( (string) $pid ); ?>" aria-busy="true">
							<li aria-hidden="true"><span class="kq-skeleton kq-skeleton-line" style="width:76%;"></span></li>
							<li aria-hidden="true"><span class="kq-skeleton kq-skeleton-line" style="width:62%;"></span></li>
							<li aria-hidden="true"><span class="kq-skeleton kq-skeleton-line" style="width:70%;"></span></li>
						</ul>
					</div>
				<?php endif; ?>
			</aside>
		</div>

		<!-- Error Report Modal -->
		<div class="kq-modal" id="kq-report-modal" role="dialog" aria-modal="true" aria-labelledby="kq-report-modal-title" hidden>
			<div class="kq-modal-box">
				<h3 id="kq-report-modal-title"><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_modal_title', 'گزارش خطا یا پیشنهاد اصلاح اطلاعات' ) ); ?></h3>
				<form data-kq-report-form>
					<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
					<input type="hidden" name="place_id" value="<?php echo esc_attr( (string) $pid ); ?>" />
					<div class="kq-field">
						<label for="kq-report-reason">موضوع خطا</label>
						<select id="kq-report-reason" name="reason" class="kq-select">
							<option value="تغییر شماره تماس یا آدرس">تغییر شماره تماس یا آدرس</option>
							<option value="تغییر ساعات کاری">تغییر ساعات کاری</option>
							<option value="مکان تعطیل شده است">مکان تعطیل شده است</option>
							<option value="سایر موارد">سایر موارد</option>
						</select>
					</div>
					<div class="kq-field">
						<label for="kq-report-details">توضیحات اصلاحی</label>
						<textarea id="kq-report-details" name="details" rows="3" class="kq-input" required></textarea>
					</div>
					<?php if ( function_exists( 'kojaqom_render_turnstile_widget' ) ) { kojaqom_render_turnstile_widget(); } ?>
					<div class="kq-action-row">
						<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_submit_btn', 'ارسال گزارش' ) ); ?></button>
						<button type="button" class="kq-btn kq-btn-outline" data-kq-close-report><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_close_btn', 'بستن' ) ); ?></button>
					</div>
					<div class="kq-form-status" data-kq-form-status role="status" aria-live="polite"></div>
				</form>
			</div>
		</div>
		<?php if ( 0 === $owner_id ) : ?>
			<!-- Claim Business Ownership Modal -->
			<div class="kq-modal" id="kq-claim-modal" role="dialog" aria-modal="true" aria-labelledby="kq-claim-modal-title" hidden>
				<div class="kq-modal-box">
					<h3 id="kq-claim-modal-title"><?php echo esc_html( kojaqom_ui( 'place_detail', 'claim_modal_title', 'درخواست احراز و ثبت مالکیت کسب‌وکار' ) ); ?></h3>
					<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'place_detail', 'claim_modal_desc', 'اگر مالک یا مدیر این مجموعه هستید، مشخصات خود را ثبت کنید تا پس از احراز هویت، پنل مدیریت اختصاصی برای شما فعال شود.' ) ); ?></p>
					<form data-kq-claim-form>
						<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
						<input type="hidden" name="place_id" value="<?php echo esc_attr( (string) $pid ); ?>" />
						<div class="kq-field">
							<label for="kq-claim-owner-name">نام و نام خانوادگی مالک / مدیر *</label>
							<input id="kq-claim-owner-name" type="text" name="owner_name" class="kq-input" required />
						</div>
						<div class="kq-field">
							<label for="kq-claim-phone">شماره تماس جهت احراز هویت *</label>
							<input id="kq-claim-phone" type="tel" name="phone" dir="ltr" class="kq-input" placeholder="0912xxxxxxx" required />
						</div>
						<div class="kq-field">
							<label for="kq-claim-notes">توضیحات یا شماره جواز / لینک رسمی (اختیاری)</label>
							<textarea id="kq-claim-notes" name="notes" rows="3" class="kq-input"></textarea>
						</div>
						<?php if ( function_exists( 'kojaqom_render_turnstile_widget' ) ) { kojaqom_render_turnstile_widget(); } ?>
						<div class="kq-action-row">
							<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( kojaqom_ui( 'place_detail', 'claim_submit_btn', 'ارسال درخواست مالکیت' ) ); ?></button>
							<button type="button" class="kq-btn kq-btn-outline" data-kq-close-claim><?php echo esc_html( kojaqom_ui( 'place_detail', 'report_close_btn', 'بستن' ) ); ?></button>
						</div>
						<div class="kq-form-status" data-kq-form-status role="status" aria-live="polite"></div>
					</form>
				</div>
			</div>
		<?php endif; ?>
		<!-- Lightbox Modal for Place Gallery -->
		<div class="kq-modal" id="kq-lightbox-modal" role="dialog" aria-modal="true" aria-label="نمایش بزرگ تصویر مکان" hidden>
			<div class="kq-lightbox-box">
				<button type="button" class="kq-btn kq-btn-outline kq-lightbox-close" data-kq-close-lightbox aria-label="بستن گالری">بستن ×</button>
				<img id="kq-lightbox-img" src="" alt="<?php the_title_attribute(); ?>" />
			</div>
		</div>
	</article>
	<?php
endwhile;

get_footer();
