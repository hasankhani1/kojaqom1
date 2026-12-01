<?php
/**
 * 12 Production Shortcodes for KojaQom Core (fully driven by System Management Pages CMS):
 * [kojaqom_map], [kojaqom_submit_place], [kojaqom_business_portal],
 * [kojaqom_offers], [kojaqom_advertising], [kojaqom_bookmarks],
 * [kojaqom_contact], [kojaqom_user_account], [kojaqom_brand_profile],
 * [kojaqom_about], [kojaqom_guide], [kojaqom_terms].
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_shortcode( 'kojaqom_map', 'kojaqom_shortcode_map' );
add_shortcode( 'kojaqom_submit_place', 'kojaqom_shortcode_submit_place' );
add_shortcode( 'kojaqom_business_portal', 'kojaqom_shortcode_business_portal' );
add_shortcode( 'kojaqom_offers', 'kojaqom_shortcode_offers' );
add_shortcode( 'kojaqom_advertising', 'kojaqom_shortcode_advertising' );
add_shortcode( 'kojaqom_bookmarks', 'kojaqom_shortcode_bookmarks' );
add_shortcode( 'kojaqom_contact', 'kojaqom_shortcode_contact' );
add_shortcode( 'kojaqom_user_account', 'kojaqom_shortcode_user_account' );
add_shortcode( 'kojaqom_brand_profile', 'kojaqom_shortcode_brand_profile' );
add_shortcode( 'kojaqom_about', 'kojaqom_shortcode_about' );
add_shortcode( 'kojaqom_guide', 'kojaqom_shortcode_guide' );
add_shortcode( 'kojaqom_terms', 'kojaqom_shortcode_terms' );

/**
 * Helper: Render hierarchical `<option>` tags for `place_category` (parents + indented subcategories).
 */
function kojaqom_render_category_options( string $selected_slug = '' ): void {
	$all_cats = get_terms(
		array(
			'taxonomy'   => 'place_category',
			'hide_empty' => false,
			'orderby'    => 'name',
			'order'      => 'ASC',
		)
	);
	if ( ! is_array( $all_cats ) || empty( $all_cats ) ) {
		return;
	}
	$by_parent = array();
	foreach ( $all_cats as $cat ) {
		$by_parent[ (int) $cat->parent ][] = $cat;
	}
	$walk = static function ( int $parent_id, int $depth ) use ( &$walk, $by_parent, $selected_slug ): void {
		if ( empty( $by_parent[ $parent_id ] ) ) {
			return;
		}
		$prefix = $depth > 0 ? str_repeat( '— ', $depth ) : '';
		foreach ( $by_parent[ $parent_id ] as $cat ) {
			printf(
				'<option value="%s"%s>%s</option>',
				esc_attr( (string) $cat->slug ),
				selected( $selected_slug, (string) $cat->slug, false ),
				esc_html( $prefix . (string) $cat->name )
			);
			$walk( (int) $cat->term_id, $depth + 1 );
		}
	};
	$walk( 0, 0 );
}

/**
 * Helper: Render optional Cloudflare Turnstile widget when configured in settings.
 */
function kojaqom_render_turnstile_widget(): void {
	if ( ! function_exists( 'kojaqom_get_turnstile_config' ) ) {
		return;
	}
	$cfg = kojaqom_get_turnstile_config();
	if ( ! $cfg['enabled'] ) {
		return;
	}
	if ( function_exists( 'wp_enqueue_script' ) ) {
		wp_enqueue_script( 'cloudflare-turnstile', 'https://challenges.cloudflare.com/turnstile/v0/api.js', array(), null, true );
	}
	echo '<div class="cf-turnstile" data-sitekey="' . esc_attr( $cfg['site_key'] ) . '" data-theme="light" style="margin:0.5rem 0;"></div>';
}

/**
 * Helper: Render SMS OTP Login Box only when an SMS provider is truly configured (`kojaqom_is_sms_ready()`).
 */
function kojaqom_render_sms_otp_box( string $context = 'portal' ): void {
	if ( ! function_exists( 'kojaqom_is_sms_ready' ) || ! kojaqom_is_sms_ready() ) {
		return;
	}
	$ctx  = 'account' === $context ? 'account' : 'portal';
	$hint = 'account' === $ctx
		? 'شماره موبایل ثبت‌شده در حساب کاربری خود را وارد کنید تا کد ۶ رقمی ارسال شود.'
		: 'شماره موبایل ثبت‌شده در پرونده کسب‌وکار خود را وارد کنید تا کد ۶ رقمی ارسال شود.';
	?>
	<div class="kq-otp-box" data-kq-otp-login data-otp-context="<?php echo esc_attr( $ctx ); ?>" style="margin-top:1.25rem;padding-top:1.1rem;border-top:1px solid var(--kq-border);">
		<h3 style="margin:0 0 0.35rem;font-size:1.05rem;">ورود سریع با کد پیامکی (OTP)</h3>
		<p class="kq-muted" style="margin:0 0 0.75rem;font-size:0.88rem;"><?php echo esc_html( $hint ); ?></p>
		<form class="kq-inline-reply" data-kq-otp-request-form style="flex-wrap:wrap;">
			<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
			<input type="tel" name="phone" dir="ltr" class="kq-input" required placeholder="09123456789" />
			<button type="submit" class="kq-btn kq-btn-outline">ارسال کد تایید</button>
			<div style="flex-basis:100%;"><?php kojaqom_render_turnstile_widget(); ?></div>
		</form>
		<form class="kq-inline-reply" data-kq-otp-verify-form hidden style="margin-top:0.6rem;">
			<input type="hidden" name="phone" value="" />
			<input type="text" name="code" dir="ltr" inputmode="numeric" maxlength="6" class="kq-input" required placeholder="کد ۶ رقمی پیامک‌شده" />
			<button type="submit" class="kq-btn kq-btn-primary">تایید و ورود</button>
		</form>
		<div class="kq-form-status" data-kq-otp-status style="margin-top:0.45rem;"></div>
	</div>
	<?php
}

/**
 * [kojaqom_map] - Interactive clustered Qom map.
 */
function kojaqom_shortcode_map(): string {
	$hoods = get_terms( array( 'taxonomy' => 'place_neighborhood', 'hide_empty' => false ) );
	$p     = kojaqom_get_pages_content()['interactive_pages'];

	ob_start();
	?>
	<section class="kq-map-app" data-kojaqom-map-root>
		<div class="kq-map-toolbar">
			<input type="search" class="kq-input" id="kq-map-q" placeholder="<?php echo esc_attr( (string) $p['map_search_placeholder'] ); ?>" />
			<select class="kq-select" id="kq-map-cat">
				<option value=""><?php echo esc_html( (string) $p['map_all_cats'] ); ?></option>
				<?php kojaqom_render_category_options(); ?>
			</select>
			<select class="kq-select" id="kq-map-hood">
				<option value=""><?php echo esc_html( (string) $p['map_all_hoods'] ); ?></option>
				<?php if ( is_array( $hoods ) ) : ?>
					<?php foreach ( $hoods as $h ) : ?>
						<option value="<?php echo esc_attr( $h->slug ); ?>"><?php echo esc_html( $h->name ); ?></option>
					<?php endforeach; ?>
				<?php endif; ?>
			</select>
			<label class="kq-check-inline">
				<input type="checkbox" id="kq-map-open-now" value="1" />
				<span><?php echo esc_html( (string) ( $p['map_open_now_label'] ?? 'فقط اکنون باز' ) ); ?></span>
			</label>
			<button type="button" class="kq-btn kq-btn-primary" id="kq-map-locate"><?php echo esc_html( (string) $p['map_locate_btn'] ); ?></button>
			<button type="button" class="kq-btn kq-btn-outline" id="kq-map-reset"><?php echo esc_html( (string) ( $p['map_reset_btn'] ?? 'پاک‌سازی فیلترها' ) ); ?></button>
			<span class="kq-map-counter" id="kq-map-count"><?php echo esc_html( (string) $p['map_loading_text'] ); ?></span>
		</div>
		<div id="kojaqom-interactive-map" class="kq-map-canvas" style="height: 560px;"></div>
	</section>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_submit_place] - Public place / business submission form.
 */
function kojaqom_shortcode_submit_place(): string {
	$settings = kojaqom_get_site_settings();
	$pf       = kojaqom_get_pages_content()['portal_forms'];
	if ( empty( $settings['enable_submissions'] ) ) {
		return '<div class="kq-card"><p>' . esc_html( (string) $pf['submit_disabled_msg'] ) . '</p></div>';
	}

	$hoods          = get_terms( array( 'taxonomy' => 'place_neighborhood', 'hide_empty' => false ) );
	$requested_plan = isset( $_GET['plan'] ) ? sanitize_key( wp_unslash( $_GET['plan'] ) ) : '';
	if ( ! in_array( $requested_plan, array( 'featured', 'vip' ), true ) ) {
		$requested_plan = '';
	}

	ob_start();
	?>
	<div class="kq-card kq-form-card">
		<h1 class="kq-section-title" style="margin-top:0;"><?php echo esc_html( (string) $pf['submit_title'] ); ?></h1>
		<p class="kq-muted"><?php echo esc_html( (string) $pf['submit_subtitle'] ); ?></p>
		<?php if ( '' !== $requested_plan ) : ?>
			<div class="kq-alert kq-alert-success">
				درخواست شما با اولویت <strong><?php echo esc_html( kojaqom_label( 'plan', $requested_plan ) ); ?></strong> ثبت خواهد شد و کارشناسان تبلیغات کجاقم جهت فعال‌سازی با شما تماس می‌گیرند.
			</div>
		<?php endif; ?>
		<form id="kq-submit-place-form" class="kq-form-grid" data-kq-submit-place>
			<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
			<input type="hidden" name="requested_plan" value="<?php echo esc_attr( $requested_plan ); ?>" />
			<div class="kq-field">
				<label for="kq-sub-name">نام مکان یا کسب‌وکار *</label>
				<input id="kq-sub-name" name="business_name" type="text" required class="kq-input" placeholder="مثال: کافه سنتی گذر خان" />
			</div>
			<div class="kq-field">
				<label for="kq-sub-type">نوع مکان *</label>
				<select id="kq-sub-type" name="place_type" class="kq-select">
					<option value="business">کسب‌وکار / فروشگاه / رستوران</option>
					<option value="landmark">جاذبه گردشگری / تاریخی</option>
					<option value="service">خدمات شهری / هتل / درمانی</option>
				</select>
			</div>
			<div class="kq-field">
				<label for="kq-sub-cat">دسته‌بندی *</label>
				<select id="kq-sub-cat" name="category" class="kq-select">
					<?php kojaqom_render_category_options(); ?>
				</select>
			</div>
			<div class="kq-field">
				<label for="kq-sub-hood">محله در قم *</label>
				<select id="kq-sub-hood" name="neighborhood" class="kq-select">
					<?php if ( is_array( $hoods ) ) : ?>
						<?php foreach ( $hoods as $h ) : ?>
							<option value="<?php echo esc_attr( $h->slug ); ?>"><?php echo esc_html( $h->name ); ?></option>
						<?php endforeach; ?>
					<?php endif; ?>
				</select>
			</div>
			<div class="kq-field">
				<label for="kq-sub-owner">نام مالک یا رابط *</label>
				<input id="kq-sub-owner" name="owner_name" type="text" required class="kq-input" />
			</div>
			<div class="kq-field">
				<label for="kq-sub-phone">شماره تماس *</label>
				<input id="kq-sub-phone" name="phone" type="tel" dir="ltr" required class="kq-input" placeholder="0912xxxxxxx" />
			</div>
			<div class="kq-field kq-field-full">
				<label for="kq-sub-address">نشانی دقیق *</label>
				<input id="kq-sub-address" name="address" type="text" required class="kq-input" placeholder="قم، محله، خیابان، پلاک" />
			</div>
			<div class="kq-field kq-field-full">
				<label>انتخاب موقعیت روی نقشه قم (کلیک یا جابه‌جایی نشانگر)</label>
				<div class="kq-map-canvas" style="height:260px;" data-kq-pin-picker data-lat-input="kq-sub-lat" data-lng-input="kq-sub-lng"></div>
				<div style="display:flex;gap:0.75rem;margin-top:0.5rem;">
					<input id="kq-sub-lat" name="lat" type="text" dir="ltr" class="kq-input" value="34.6416" readonly />
					<input id="kq-sub-lng" name="lng" type="text" dir="ltr" class="kq-input" value="50.8789" readonly />
				</div>
			</div>
			<div class="kq-field kq-field-full">
				<label for="kq-sub-desc">معرفی کوتاه و خدمات</label>
				<textarea id="kq-sub-desc" name="description" rows="4" class="kq-input"></textarea>
			</div>
			<div class="kq-field kq-field-full">
				<?php kojaqom_render_turnstile_widget(); ?>
				<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( (string) $pf['submit_btn_label'] ); ?></button>
				<div class="kq-form-status" data-kq-form-status></div>
			</div>
		</form>
	</div>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_business_portal] - Authenticated Business Owner Portal.
 */
function kojaqom_shortcode_business_portal(): string {
	$pf = kojaqom_get_pages_content()['portal_forms'];

	if ( ! is_user_logged_in() ) {
		ob_start();
		?>
		<div class="kq-card kq-portal-login">
			<h1 style="margin-top:0;font-size:1.5rem;"><?php echo esc_html( (string) $pf['portal_login_title'] ); ?></h1>
			<p class="kq-muted"><?php echo esc_html( (string) $pf['portal_login_subtitle'] ); ?></p>
			<?php
			wp_login_form(
				array(
					'redirect'       => kojaqom_get_page_url( 'business_portal', 'business-portal' ),
					'label_username' => 'نام کاربری یا ایمیل',
					'label_password' => 'رمز عبور',
					'label_remember' => 'مرا به خاطر بسپار',
					'label_log_in'   => (string) $pf['portal_login_btn'],
				)
			);
			kojaqom_render_sms_otp_box( 'portal' );
			?>
			<div class="kq-login-links">
				<a href="<?php echo esc_url( wp_lostpassword_url( kojaqom_get_page_url( 'business_portal', 'business-portal' ) ) ); ?>">فراموشی رمز عبور؟</a>
				<?php if ( get_option( 'users_can_register' ) ) : ?>
					<span>•</span>
					<a href="<?php echo esc_url( wp_registration_url() ); ?>">ساخت حساب کاربری جدید</a>
				<?php endif; ?>
			</div>
		</div>
		<?php
		return (string) ob_get_clean();
	}

	global $wpdb;
	$t     = kojaqom_get_tables();
	$user  = wp_get_current_user();
	$owner = kojaqom_get_owner_by_wp_user( (int) $user->ID );

	if ( $owner && ! kojaqom_is_owner_portal_active( $owner ) ) {
		return '<div class="kq-card"><h1 style="margin-top:0;font-size:1.4rem;">دسترسی پرتال غیرفعال است</h1><p class="kq-muted">دسترسی پنل کسب‌وکار برای پرونده شما توسط مدیریت سیستم موقتاً غیرفعال شده است. جهت پیگیری با پشتیبانی کجاقم تماس بگیرید.</p></div>';
	}

	if ( ! $owner && current_user_can( 'kojaqom_access_crm' ) ) {
		ob_start();
		?>
		<div class="kq-card">
			<span class="kq-badge kq-badge-teal">حالت پیش‌نمایش مدیریتی</span>
			<h1 style="margin:0.65rem 0 0.35rem;font-size:1.45rem;">حساب کاربری شما به پرونده صاحب کسب‌وکار متصل نیست</h1>
			<p class="kq-muted">شما با دسترسی مدیر سیستم وارد شده‌اید. برای مشاهده و آزمایش کامل پنل یک کسب‌وکار (آمار، شعب، تیکت و درگاه پرداخت)، از بخش مدیریت CRM یک پرونده صاحب کسب‌وکار را به حساب کاربری خود متصل کنید.</p>
			<div class="kq-action-row">
				<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-owners' ) ); ?>">مدیریت صاحبان کسب‌وکار در CRM ←</a>
				<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( wp_logout_url( home_url( '/' ) ) ); ?>"><?php echo esc_html( (string) $pf['portal_logout_btn'] ); ?></a>
			</div>
		</div>
		<?php
		return (string) ob_get_clean();
	}

	if ( ! $owner ) {
		return '<div class="kq-card"><h1 style="margin-top:0;font-size:1.4rem;">حساب کسب‌وکار فعال یافت نشد</h1><p class="kq-muted">حساب کاربری شما هنوز به یک پرونده کسب‌وکار در CRM کجاقم متصل نشده است. با پشتیبانی کجاقم تماس بگیرید.</p></div>';
	}

	$owner_id   = (int) $owner->id;
	$portal_url = kojaqom_get_page_url( 'business_portal', 'business-portal' );

	$places_page = max( 1, absint( $_GET['kq_pp'] ?? 1 ) );
	$places_pp   = 10;
	$all_places  = get_posts(
		array(
			'post_type'      => 'kojaqom_place',
			'post_status'    => array( 'publish', 'pending' ),
			'posts_per_page' => -1,
			'meta_query'     => array(
				array(
					'key'   => '_kojaqom_owner_id',
					'value' => $owner_id,
				),
			),
		)
	);
	$places_total = count( $all_places );
	$places_pages = max( 1, (int) ceil( $places_total / $places_pp ) );
	$places_page  = min( $places_page, $places_pages );
	$places       = array_slice( $all_places, ( $places_page - 1 ) * $places_pp, $places_pp );

	$place_ids = wp_list_pluck( $all_places, 'ID' );
	$stats     = (object) array(
		'views'  => 0,
		'phones' => 0,
		'maps'   => 0,
		'social' => 0,
	);

	if ( ! empty( $place_ids ) ) {
		$placeholders = implode( ',', array_fill( 0, count( $place_ids ), '%d' ) );
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$row = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT COALESCE(SUM(views_count),0) AS views, COALESCE(SUM(phone_clicks),0) AS phones, COALESCE(SUM(map_clicks),0) AS maps, COALESCE(SUM(social_clicks),0) AS social FROM {$t['place_geo']} WHERE place_id IN ({$placeholders})",
				...$place_ids
			)
		);
		if ( $row ) {
			$stats = $row;
		}
	}

	$branches = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['branches']} WHERE owner_id = %d ORDER BY is_primary DESC, id DESC", $owner_id ) );
	$hoods    = get_terms( array( 'taxonomy' => 'place_neighborhood', 'hide_empty' => false ) );

	$tk_page  = max( 1, absint( $_GET['kq_tp'] ?? 1 ) );
	$tk_pp    = 10;
	$tk_total = $owner_id > 0 ? (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['tickets']} WHERE owner_id = %d", $owner_id ) ) : 0;
	$tk_pages = max( 1, (int) ceil( $tk_total / $tk_pp ) );
	$tk_page  = min( $tk_page, $tk_pages );
	$tickets  = $owner_id > 0
		? $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['tickets']} WHERE owner_id = %d ORDER BY id DESC LIMIT %d OFFSET %d", $owner_id, $tk_pp, ( $tk_page - 1 ) * $tk_pp ) )
		: array();

	$reviews = ! empty( $place_ids )
		? get_comments(
			array(
				'post__in' => $place_ids,
				'status'   => 'approve',
				'number'   => 20,
			)
		)
		: array();

	$pay_page  = max( 1, absint( $_GET['kq_payp'] ?? 1 ) );
	$pay_pp    = 10;
	$pay_total = $owner_id > 0 ? (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['payments']} WHERE owner_id = %d", $owner_id ) ) : 0;
	$pay_pages = max( 1, (int) ceil( $pay_total / $pay_pp ) );
	$pay_page  = min( $pay_page, $pay_pages );
	$payments  = $owner_id > 0
		? $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['payments']} WHERE owner_id = %d ORDER BY id DESC LIMIT %d OFFSET %d", $owner_id, $pay_pp, ( $pay_page - 1 ) * $pay_pp ) )
		: array();

	$campaigns = $owner_id > 0
		? $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['campaigns']} WHERE owner_id = %d ORDER BY id DESC LIMIT 10", $owner_id ) )
		: array();

	$settings   = kojaqom_get_site_settings();
	$feat_price = (int) ( $settings['featured_plan_price'] ?? 950000 );
	$vip_price  = (int) ( $settings['vip_plan_price'] ?? 2400000 );
	$paid_flag  = isset( $_GET['kq_paid'] ) ? sanitize_text_field( wp_unslash( $_GET['kq_paid'] ) ) : '';
	$paid_ref   = isset( $_GET['kq_ref'] ) ? sanitize_text_field( wp_unslash( $_GET['kq_ref'] ) ) : '';

	ob_start();
	?>
	<div class="kq-portal" data-kq-portal>
		<?php if ( '1' === $paid_flag ) : ?>
			<div class="kq-alert kq-alert-success">
				پرداخت شما با موفقیت تایید شد و پکیج تبلیغاتی کسب‌وکار شما به مدت ۳۰ روز فعال گردید.
				<?php if ( '' !== $paid_ref ) : ?>
					<strong>کد رهگیری بانکی: <span dir="ltr"><?php echo esc_html( $paid_ref ); ?></span></strong>
				<?php endif; ?>
			</div>
		<?php elseif ( '0' === $paid_flag ) : ?>
			<div class="kq-alert kq-alert-warn">پرداخت تکمیل نشد یا توسط کاربر لغو گردید. در صورت کسر وجه، مبلغ ظرف ۷۲ ساعت به حساب شما بازمی‌گردد.</div>
		<?php endif; ?>

		<header class="kq-portal-header kq-card">
			<div>
				<span class="kq-badge kq-badge-teal"><?php echo esc_html( kojaqom_label( 'plan', (string) $owner->plan_type ) ); ?></span>
				<?php if ( ! empty( $owner->plan_expires_at ) ) : ?>
					<span class="kq-badge">انقضای پکیج: <?php echo esc_html( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $owner->plan_expires_at ) : substr( (string) $owner->plan_expires_at, 0, 10 ) ); ?></span>
				<?php endif; ?>
				<h1 style="margin:0.5rem 0 0.25rem;font-size:1.55rem;"><?php echo esc_html( $owner->brand_name ?: $owner->name ); ?></h1>
				<p class="kq-muted" style="margin:0;"><?php echo esc_html( (string) $pf['portal_notice_text'] ); ?></p>
			</div>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( wp_logout_url( home_url( '/' ) ) ); ?>"><?php echo esc_html( (string) $pf['portal_logout_btn'] ); ?></a>
		</header>

		<div class="kq-kpi-grid">
			<div class="kq-kpi-card"><span><?php echo esc_html( (string) $pf['portal_kpi_views'] ); ?></span><strong><?php echo esc_html( number_format_i18n( (int) $stats->views ) ); ?></strong></div>
			<div class="kq-kpi-card"><span><?php echo esc_html( (string) $pf['portal_kpi_phones'] ); ?></span><strong><?php echo esc_html( number_format_i18n( (int) $stats->phones ) ); ?></strong></div>
			<div class="kq-kpi-card"><span><?php echo esc_html( (string) $pf['portal_kpi_maps'] ); ?></span><strong><?php echo esc_html( number_format_i18n( (int) $stats->maps ) ); ?></strong></div>
			<div class="kq-kpi-card"><span><?php echo esc_html( (string) $pf['portal_kpi_social'] ); ?></span><strong><?php echo esc_html( number_format_i18n( (int) $stats->social ) ); ?></strong></div>
		</div>

		<?php if ( ! empty( $all_places ) ) :
			$available_gws = function_exists( 'kojaqom_get_available_payment_gateways' ) ? kojaqom_get_available_payment_gateways() : array();
			$default_gw    = sanitize_key( (string) ( $settings['default_payment_gateway'] ?? 'zarinpal' ) );
			$gw_label_text = ! empty( $available_gws ) ? implode( ' / ', array_values( $available_gws ) ) : 'زرین‌پال / زیبال';
			?>
			<div id="kq-upgrade-box" class="kq-card kq-upgrade-box" style="margin-bottom:1.25rem;" data-kq-checkout-box>
				<div class="kq-upgrade-head">
					<div>
						<h3 style="margin:0 0 0.25rem;">ارتقای آنلاین پکیج تبلیغاتی و پین طلایی نقشه قم</h3>
						<p class="kq-muted" style="margin:0;">مکان مورد نظر را انتخاب کرده و پکیج ماهانه را به صورت آنلاین (<?php echo esc_html( $gw_label_text ); ?>) فعال کنید.</p>
					</div>
					<div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
						<select id="kq-checkout-place-id" class="kq-select" style="max-width:240px;">
							<?php foreach ( $all_places as $pl ) : ?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>"><?php echo esc_html( get_the_title( $pl ) ); ?></option>
							<?php endforeach; ?>
						</select>
						<?php if ( count( $available_gws ) > 1 ) : ?>
							<select id="kq-checkout-gateway" class="kq-select" style="max-width:200px;" aria-label="انتخاب درگاه پرداخت">
								<?php foreach ( $available_gws as $gw_key => $gw_name ) : ?>
									<option value="<?php echo esc_attr( $gw_key ); ?>" <?php selected( $default_gw, $gw_key ); ?>><?php echo esc_html( $gw_name ); ?></option>
								<?php endforeach; ?>
							</select>
						<?php elseif ( 1 === count( $available_gws ) ) :
							$only_gw = array_key_first( $available_gws );
							?>
							<input type="hidden" id="kq-checkout-gateway" value="<?php echo esc_attr( (string) $only_gw ); ?>" />
						<?php endif; ?>
					</div>
				</div>
				<div class="kq-upgrade-actions">
					<button type="button" class="kq-btn kq-btn-outline" data-kq-checkout-plan="featured">
						ارتقا به برگزیده (Featured) — <?php echo esc_html( number_format_i18n( $feat_price ) ); ?> تومان
					</button>
					<button type="button" class="kq-btn kq-btn-amber" data-kq-checkout-plan="vip">
						★ ارتقا به VIP + پین طلایی نقشه — <?php echo esc_html( number_format_i18n( $vip_price ) ); ?> تومان
					</button>
					<span class="kq-form-status" data-kq-checkout-status></span>
				</div>
			</div>
		<?php else : ?>
			<div class="kq-card" style="margin-bottom:1.25rem;">
				<h3 style="margin:0 0 0.25rem;">ابتدا مکان یا کسب‌وکار خود را متصل کنید</h3>
				<p class="kq-muted" style="margin:0 0 0.75rem;">برای فعال‌سازی پکیج‌های ویژه و نمایش آمار بازدید، ابتدا کسب‌وکار خود را ثبت کنید یا درخواست ثبت مالکیت آن را تایید نمایید.</p>
				<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( kojaqom_get_page_url( 'submit_place', 'submit-place' ) ); ?>">ثبت مکان جدید در کجاقم</a>
			</div>
		<?php endif; ?>

		<div class="kq-portal-grid">
			<div class="kq-card">
				<h3><?php echo esc_html( (string) $pf['portal_places_heading'] ); ?></h3>
				<?php if ( empty( $places ) ) : ?>
					<p class="kq-muted">مکانی به حساب شما متصل نیست.</p>
				<?php else : ?>
					<div class="kq-ticket-list">
						<?php foreach ( $places as $pl ) : ?>
							<details class="kq-ticket-thread">
								<summary>
									<strong><?php echo esc_html( get_the_title( $pl ) ); ?></strong>
									<span class="kq-badge"><?php echo 'publish' === $pl->post_status ? 'منتشرشده • ویرایش' : 'در انتظار تایید'; ?></span>
								</summary>
								<div class="kq-ticket-body">
									<div style="margin-bottom:0.75rem;">
										<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( get_permalink( $pl ) ); ?>">مشاهده صفحه عمومی ↗</a>
									</div>
									<form class="kq-form-grid" data-kq-portal-edit-place="<?php echo esc_attr( (string) $pl->ID ); ?>">
										<input type="tel" name="phone" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_phone', true ) ); ?>" placeholder="شماره تماس" />
										<input type="url" name="website" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_website', true ) ); ?>" placeholder="وب‌سایت" />
										<input type="text" name="instagram" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_instagram', true ) ); ?>" placeholder="آیدی اینستاگرام" />
										<input type="text" name="eitaa" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_eitaa', true ) ); ?>" placeholder="آیدی ایتا" />
										<input type="text" name="telegram" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_telegram', true ) ); ?>" placeholder="آیدی تلگرام" />
										<input type="tel" name="whatsapp" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_whatsapp', true ) ); ?>" placeholder="شماره واتساپ (989...)" />
										<input type="text" name="address" class="kq-input kq-field-full" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_address', true ) ); ?>" placeholder="نشانی دقیق" />
										<textarea name="excerpt" rows="2" class="kq-input kq-field-full" placeholder="معرفی کوتاه مکان"><?php echo esc_textarea( wp_strip_all_tags( get_the_excerpt( $pl ) ) ); ?></textarea>
										<?php
										$pl_hours_raw = json_decode( (string) get_post_meta( $pl->ID, '_kojaqom_working_hours', true ), true );
										if ( ! is_array( $pl_hours_raw ) ) {
											$pl_hours_raw = array();
										}
										$portal_days = array(
											'saturday'  => 'شنبه',
											'sunday'    => 'یکشنبه',
											'monday'    => 'دوشنبه',
											'tuesday'   => 'سه‌شنبه',
											'wednesday' => 'چهارشنبه',
											'thursday'  => 'پنج‌شنبه',
											'friday'    => 'جمعه',
										);
										?>
										<details class="kq-field-full" style="border:1px solid var(--kq-border);border-radius:10px;padding:0.65rem 0.85rem;background:var(--kq-bg);">
											<summary style="cursor:pointer;font-weight:700;font-size:0.9rem;">ویرایش ساعات کاری هفته ▾</summary>
											<div class="kq-hours-edit-grid">
												<?php foreach ( $portal_days as $dk => $dlabel ) :
													$drow    = isset( $pl_hours_raw[ $dk ] ) && is_array( $pl_hours_raw[ $dk ] ) ? $pl_hours_raw[ $dk ] : array();
													$dopen   = (string) ( $drow['open'] ?? '09:00' );
													$dclose  = (string) ( $drow['close'] ?? '22:00' );
													$dclosed = ! empty( $drow['closed'] );
													?>
													<div class="kq-hours-edit-row" data-kq-hour-day="<?php echo esc_attr( $dk ); ?>">
														<strong><?php echo esc_html( $dlabel ); ?></strong>
														<input type="time" data-kq-hour-open value="<?php echo esc_attr( $dopen ); ?>" class="kq-input" />
														<span>تا</span>
														<input type="time" data-kq-hour-close value="<?php echo esc_attr( $dclose ); ?>" class="kq-input" />
														<label class="kq-check-inline">
															<input type="checkbox" data-kq-hour-closed value="1" <?php checked( $dclosed ); ?> />
															<span>تعطیل</span>
														</label>
													</div>
												<?php endforeach; ?>
											</div>
										</details>
										<div class="kq-field-full">
											<button type="submit" class="kq-btn kq-btn-primary">ذخیره تغییرات مکان</button>
											<span class="kq-form-status" data-kq-form-status></span>
										</div>
									</form>
									<?php
									$pl_gallery_raw = (string) get_post_meta( $pl->ID, '_kojaqom_gallery_ids', true );
									$pl_gallery_ids = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $pl_gallery_raw ) ) ) ) );
									?>
									<div style="margin-top:0.85rem;padding-top:0.85rem;border-top:1px dashed var(--kq-border);">
										<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
											<strong style="font-size:0.9rem;">گالری تصاویر مکان</strong>
											<span class="kq-muted" style="font-size:0.82rem;"><?php echo esc_html( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( count( $pl_gallery_ids ) . ' از ۸ تصویر' ) : ( count( $pl_gallery_ids ) . ' / 8' ) ); ?></span>
										</div>
										<?php if ( ! empty( $pl_gallery_ids ) ) : ?>
											<div class="kq-portal-gallery-grid">
												<?php foreach ( $pl_gallery_ids as $gid ) :
													$gurl = wp_get_attachment_image_url( $gid, 'thumbnail' );
													if ( ! $gurl ) {
														continue;
													}
													?>
													<div class="kq-portal-gallery-thumb" data-kq-gallery-item="<?php echo esc_attr( (string) $gid ); ?>">
														<img src="<?php echo esc_url( $gurl ); ?>" alt="" loading="lazy" />
														<button type="button" class="kq-portal-gallery-del" data-kq-delete-media data-place-id="<?php echo esc_attr( (string) $pl->ID ); ?>" data-att-id="<?php echo esc_attr( (string) $gid ); ?>" title="حذف تصویر از گالری">×</button>
													</div>
												<?php endforeach; ?>
											</div>
										<?php else : ?>
											<p class="kq-muted" style="margin:0 0 0.5rem;font-size:0.84rem;">تصویری در گالری ثبت نشده است.</p>
										<?php endif; ?>
										<form class="kq-inline-reply" data-kq-portal-media-upload="<?php echo esc_attr( (string) $pl->ID ); ?>" enctype="multipart/form-data" style="margin-top:0.65rem;flex-wrap:wrap;">
											<select name="target" class="kq-select" style="max-width:170px;">
												<option value="featured">تصویر شاخص مکان</option>
												<option value="gallery">افزودن به گالری (حداکثر ۸)</option>
											</select>
											<input type="file" name="image" accept="image/jpeg,image/png,image/webp" class="kq-input" style="max-width:240px;" required />
											<button type="submit" class="kq-btn kq-btn-outline">بارگذاری تصویر</button>
											<span class="kq-form-status" data-kq-form-status></span>
										</form>
									</div>
								</div>
							</details>
						<?php endforeach; ?>
					</div>
					<?php if ( $places_pages > 1 ) : ?>
						<div class="kq-action-row" style="margin-top:0.75rem;">
							<?php for ( $i = 1; $i <= $places_pages; $i++ ) : ?>
								<a class="kq-btn <?php echo $i === $places_page ? 'kq-btn-primary' : 'kq-btn-outline'; ?>" href="<?php echo esc_url( add_query_arg( array( 'kq_pp' => $i, 'kq_tp' => $tk_page, 'kq_payp' => $pay_page ), $portal_url ) ); ?>"><?php echo esc_html( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $i ) : (string) $i ); ?></a>
							<?php endfor; ?>
						</div>
					<?php endif; ?>
				<?php endif; ?>

				<h4 style="margin-top:1.5rem;"><?php echo esc_html( (string) $pf['portal_add_branch_heading'] ); ?></h4>
				<form class="kq-form-grid" data-kq-portal-branch>
					<input type="text" name="title" class="kq-input" required placeholder="عنوان شعبه (مثال: شعبه سالاریه)" />
					<input type="text" name="manager_name" class="kq-input" placeholder="نام مدیر شعبه" />
					<input type="tel" name="phone" dir="ltr" class="kq-input" placeholder="تلفن شعبه" />
					<input type="text" name="working_hours_label" class="kq-input" placeholder="ساعت کاری (۹ تا ۲۳)" />
					<select name="neighborhood_slug" class="kq-select">
						<option value="">— محله شعبه (اختیاری) —</option>
						<?php if ( is_array( $hoods ) ) : ?>
							<?php foreach ( $hoods as $hd ) : ?>
								<option value="<?php echo esc_attr( $hd->slug ); ?>"><?php echo esc_html( $hd->name ); ?></option>
							<?php endforeach; ?>
						<?php endif; ?>
					</select>
					<?php if ( ! empty( $all_places ) ) : ?>
						<select name="place_id" class="kq-select">
							<option value="0">— اتصال به مکان اصلی (اختیاری) —</option>
							<?php foreach ( $all_places as $pl ) : ?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>"><?php echo esc_html( get_the_title( $pl ) ); ?></option>
							<?php endforeach; ?>
						</select>
					<?php endif; ?>
					<input type="text" name="address" class="kq-input kq-field-full" required placeholder="نشانی کامل شعبه" />
					<label class="kq-check-inline kq-field-full">
						<input type="checkbox" name="is_primary" value="1" />
						<span>تنظیم به عنوان شعبه اصلی / مرکزی</span>
					</label>
					<button type="submit" class="kq-btn kq-btn-primary">ثبت شعبه جدید</button>
					<div class="kq-form-status" data-kq-form-status></div>
				</form>

				<?php if ( ! empty( $branches ) ) : ?>
					<div class="kq-ticket-list" style="margin-top:1rem;">
						<?php foreach ( $branches as $br ) : ?>
							<details class="kq-ticket-thread" data-kq-branch-item="<?php echo esc_attr( (string) $br->id ); ?>">
								<summary>
									<span>
										<strong><?php echo esc_html( $br->title ); ?></strong>
										<?php if ( ! empty( $br->is_primary ) ) : ?>
											<span class="kq-badge kq-badge-amber">شعبه اصلی</span>
										<?php endif; ?>
									</span>
									<span class="kq-badge"><?php echo esc_html( kojaqom_label( 'branch_status', (string) $br->status ) ); ?></span>
								</summary>
								<div class="kq-ticket-body">
									<p class="kq-muted" style="margin:0 0 0.5rem;font-size:0.88rem;"><?php echo esc_html( $br->address ); ?></p>
									<form class="kq-form-grid" data-kq-edit-branch-form="<?php echo esc_attr( (string) $br->id ); ?>">
										<input type="text" name="title" class="kq-input" required value="<?php echo esc_attr( (string) $br->title ); ?>" placeholder="عنوان شعبه" />
										<input type="text" name="manager_name" class="kq-input" value="<?php echo esc_attr( (string) $br->manager_name ); ?>" placeholder="مدیر شعبه" />
										<input type="tel" name="phone" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) $br->phone ); ?>" placeholder="تلفن شعبه" />
										<input type="text" name="working_hours_label" class="kq-input" value="<?php echo esc_attr( (string) $br->working_hours_label ); ?>" placeholder="ساعات کاری" />
										<input type="text" name="address" class="kq-input kq-field-full" required value="<?php echo esc_attr( (string) $br->address ); ?>" placeholder="نشانی کامل" />
										<div class="kq-field-full" style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
											<button type="submit" class="kq-btn kq-btn-primary">ذخیره تغییرات شعبه</button>
											<button type="button" class="kq-btn kq-btn-outline" data-kq-delete-branch="<?php echo esc_attr( (string) $br->id ); ?>" style="color:#b91c1c;border-color:#fecaca;">حذف شعبه</button>
											<span class="kq-form-status" data-kq-form-status></span>
										</div>
									</form>
								</div>
							</details>
						<?php endforeach; ?>
					</div>
				<?php endif; ?>
			</div>

			<div class="kq-card">
				<h3><?php echo esc_html( (string) $pf['portal_ticket_heading'] ); ?></h3>
				<form class="kq-form-grid" data-kq-portal-ticket>
					<input type="text" name="subject" class="kq-input kq-field-full" required placeholder="موضوع تیکت (مثال: بروزرسانی ساعات کاری ماه رمضان)" />
					<select name="category" class="kq-select">
						<option value="content_edit">درخواست ویرایش محتوا / تصاویر</option>
						<option value="billing">مالی و ارتقای پکیج VIP</option>
						<option value="event_request">ثبت رویداد یا جشنواره</option>
						<option value="technical">پشتیبانی فنی</option>
					</select>
					<select name="priority" class="kq-select">
						<option value="normal">اولویت عادی</option>
						<option value="urgent">فوری</option>
					</select>
					<?php if ( ! empty( $all_places ) ) : ?>
						<select name="place_id" class="kq-select kq-field-full">
							<option value="0">— مربوط به کدام مکان؟ (اختیاری) —</option>
							<?php foreach ( $all_places as $pl ) : ?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>"><?php echo esc_html( get_the_title( $pl ) ); ?></option>
							<?php endforeach; ?>
						</select>
					<?php endif; ?>
					<textarea name="body" rows="3" class="kq-input kq-field-full" required placeholder="شرح دقیق درخواست خود را بنویسید..."></textarea>
					<button type="submit" class="kq-btn kq-btn-primary">ارسال تیکت</button>
					<div class="kq-form-status" data-kq-form-status></div>
				</form>

				<?php if ( ! empty( $tickets ) ) : ?>
					<h4 style="margin-top:1.5rem;">تیکت‌ها و تاریخچه گفتگوهای شما</h4>
					<div class="kq-ticket-list">
						<?php foreach ( $tickets as $tk ) :
							$t_msgs = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['ticket_messages']} WHERE ticket_id = %d ORDER BY id ASC", (int) $tk->id ) );
							?>
							<details class="kq-ticket-thread">
								<summary>
									<span>#<?php echo esc_html( (string) $tk->id ); ?> — <?php echo esc_html( $tk->subject ); ?></span>
									<span class="kq-badge"><?php echo esc_html( kojaqom_label( 'ticket_status', (string) $tk->status ) ); ?></span>
								</summary>
								<div class="kq-ticket-body">
									<?php foreach ( (array) $t_msgs as $tm ) : ?>
										<div class="kq-ticket-msg <?php echo 'admin' === $tm->sender_role ? 'is-admin' : 'is-owner'; ?>">
											<div class="kq-ticket-msg-head">
												<strong><?php echo esc_html( $tm->sender_name ); ?></strong>
												<small><?php echo esc_html( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $tm->created_at, true ) : (string) $tm->created_at ); ?></small>
											</div>
											<p><?php echo esc_html( $tm->body ); ?></p>
										</div>
									<?php endforeach; ?>
									<?php if ( 'closed' !== $tk->status ) : ?>
										<form class="kq-inline-reply" data-kq-portal-ticket-reply="<?php echo esc_attr( (string) $tk->id ); ?>">
											<input type="text" name="body" class="kq-input" required placeholder="ارسال پاسخ جدید در این تیکت..." />
											<button type="submit" class="kq-btn kq-btn-primary">ارسال</button>
											<span class="kq-form-status" data-kq-form-status></span>
										</form>
									<?php endif; ?>
								</div>
							</details>
						<?php endforeach; ?>
					</div>
					<?php if ( $tk_pages > 1 ) : ?>
						<div class="kq-action-row" style="margin-top:0.75rem;">
							<?php for ( $i = 1; $i <= $tk_pages; $i++ ) : ?>
								<a class="kq-btn <?php echo $i === $tk_page ? 'kq-btn-primary' : 'kq-btn-outline'; ?>" href="<?php echo esc_url( add_query_arg( array( 'kq_pp' => $places_page, 'kq_tp' => $i, 'kq_payp' => $pay_page ), $portal_url ) ); ?>"><?php echo esc_html( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $i ) : (string) $i ); ?></a>
							<?php endfor; ?>
						</div>
					<?php endif; ?>
				<?php endif; ?>
			</div>
		</div>

		<div class="kq-card" style="margin-top:1.5rem;">
			<h3><?php echo esc_html( (string) $pf['portal_reviews_heading'] ); ?></h3>
			<?php if ( empty( $reviews ) ) : ?>
				<p class="kq-muted">دیدگاه تاییدشده‌ای برای مکان‌های شما ثبت نشده است.</p>
			<?php else : ?>
				<div class="kq-reviews-list">
					<?php foreach ( $reviews as $rev ) : ?>
						<?php $existing_reply = (string) get_comment_meta( (int) $rev->comment_ID, '_kojaqom_owner_reply', true ); ?>
						<div class="kq-review-card">
							<div class="kq-review-head">
								<strong><?php echo esc_html( $rev->comment_author ); ?></strong>
								<span><?php echo esc_html( get_the_title( (int) $rev->comment_post_ID ) ); ?></span>
							</div>
							<p><?php echo esc_html( $rev->comment_content ); ?></p>
							<form class="kq-inline-reply" data-kq-reply-review="<?php echo esc_attr( (string) $rev->comment_ID ); ?>">
								<input type="text" name="reply" class="kq-input" value="<?php echo esc_attr( $existing_reply ); ?>" placeholder="پاسخ رسمی مالک کسب‌وکار..." required />
								<button type="submit" class="kq-btn kq-btn-primary">ذخیره پاسخ</button>
								<span class="kq-form-status" data-kq-form-status></span>
							</form>
						</div>
					<?php endforeach; ?>
				</div>
			<?php endif; ?>
		</div>

		<?php if ( ! empty( $campaigns ) ) : ?>
			<div class="kq-card" style="margin-top:1.5rem;">
				<h3>آمار کمپین‌ها و پکیج‌های تبلیغاتی شما</h3>
				<div style="overflow-x:auto;">
					<table class="kq-table-compact">
						<thead>
							<tr><th>عنوان کمپین</th><th>جایگاه</th><th>وضعیت</th><th>نمایش</th><th>کلیک</th><th>نرخ کلیک</th><th>تاریخ پایان</th></tr>
						</thead>
						<tbody>
							<?php foreach ( $campaigns as $camp ) :
								$imps = (int) $camp->impressions;
								$clks = (int) $camp->clicks;
								$ctr  = $imps > 0 ? round( ( $clks / $imps ) * 100, 1 ) : 0;
								?>
								<tr>
									<td><strong><?php echo esc_html( (string) $camp->title ); ?></strong></td>
									<td><span class="kq-badge kq-badge-teal"><?php echo esc_html( kojaqom_label( 'campaign_slot', (string) $camp->slot_type ) ); ?></span></td>
									<td><?php echo esc_html( kojaqom_label( 'campaign_status', (string) $camp->status ) ); ?></td>
									<td><?php echo esc_html( number_format_i18n( $imps ) ); ?></td>
									<td><?php echo esc_html( number_format_i18n( $clks ) ); ?></td>
									<td dir="ltr"><?php echo esc_html( $ctr . '%' ); ?></td>
									<td><?php echo esc_html( ! empty( $camp->end_date ) ? ( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $camp->end_date ) : (string) $camp->end_date ) : '—' ); ?></td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
				</div>
			</div>
		<?php endif; ?>

		<?php if ( ! empty( $payments ) ) : ?>
			<div class="kq-card" style="margin-top:1.5rem;">
				<h3>تاریخچه فاکتورها و پرداخت‌های آنلاین</h3>
				<div style="overflow-x:auto;">
					<table class="kq-table-compact">
						<thead>
							<tr><th>پکیج</th><th>درگاه</th><th>مبلغ (تومان)</th><th>کد رهگیری (RefID)</th><th>وضعیت</th><th>تاریخ</th><th>رسید</th></tr>
						</thead>
						<tbody>
							<?php foreach ( $payments as $pay ) :
								$pay_date  = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) ( $pay->verified_at ?: $pay->created_at ), true ) : (string) $pay->created_at;
								$plan_lbl  = kojaqom_label( 'plan', (string) $pay->plan_type );
								$gw_lbl    = kojaqom_label( 'gateway', (string) $pay->gateway );
								$place_lbl = (int) $pay->place_id > 0 ? get_the_title( (int) $pay->place_id ) : ( $owner->brand_name ?: $owner->name );
								?>
								<tr>
									<td><span class="kq-badge kq-badge-teal"><?php echo esc_html( $plan_lbl ); ?></span></td>
									<td><?php echo esc_html( $gw_lbl ); ?></td>
									<td><?php echo esc_html( number_format_i18n( (int) $pay->amount_toman ) ); ?></td>
									<td dir="ltr"><?php echo esc_html( $pay->ref_id ?: '—' ); ?></td>
									<td><?php echo esc_html( kojaqom_label( 'payment_status', (string) $pay->status ) ); ?></td>
									<td><?php echo esc_html( $pay_date ); ?></td>
									<td>
										<?php if ( 'paid' === (string) $pay->status ) : ?>
											<button type="button" class="kq-btn kq-btn-outline" style="padding:0.25rem 0.65rem;font-size:0.8rem;"
												data-kq-print-receipt
												data-receipt-id="<?php echo esc_attr( (string) $pay->id ); ?>"
												data-receipt-owner="<?php echo esc_attr( (string) ( $owner->brand_name ?: $owner->name ) ); ?>"
												data-receipt-place="<?php echo esc_attr( (string) $place_lbl ); ?>"
												data-receipt-plan="<?php echo esc_attr( $plan_lbl ); ?>"
												data-receipt-gateway="<?php echo esc_attr( $gw_lbl ); ?>"
												data-receipt-amount="<?php echo esc_attr( number_format_i18n( (int) $pay->amount_toman ) . ' تومان' ); ?>"
												data-receipt-ref="<?php echo esc_attr( (string) ( $pay->ref_id ?: '—' ) ); ?>"
												data-receipt-date="<?php echo esc_attr( $pay_date ); ?>">
												چاپ رسید
											</button>
										<?php else : ?>
											<span class="kq-muted">—</span>
										<?php endif; ?>
									</td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
				</div>
				<?php if ( $pay_pages > 1 ) : ?>
					<div class="kq-action-row" style="margin-top:0.75rem;">
						<?php for ( $i = 1; $i <= $pay_pages; $i++ ) : ?>
							<a class="kq-btn <?php echo $i === $pay_page ? 'kq-btn-primary' : 'kq-btn-outline'; ?>" href="<?php echo esc_url( add_query_arg( array( 'kq_pp' => $places_page, 'kq_tp' => $tk_page, 'kq_payp' => $i ), $portal_url ) ); ?>"><?php echo esc_html( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $i ) : (string) $i ); ?></a>
						<?php endfor; ?>
					</div>
				<?php endif; ?>
			</div>

			<div id="kq-receipt-modal" class="kq-modal-backdrop" hidden>
				<div class="kq-card kq-receipt-sheet" style="max-width:540px;width:92%;">
					<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid var(--kq-primary);padding-bottom:0.75rem;margin-bottom:1rem;">
						<div>
							<strong style="font-size:1.15rem;color:var(--kq-primary);"><?php echo esc_html( (string) ( $settings['site_title'] ?? 'کجاقم' ) ); ?></strong>
							<div class="kq-muted" style="font-size:0.82rem;">رسید رسمی پرداخت آنلاین پکیج تبلیغاتی</div>
						</div>
						<span class="kq-badge kq-badge-teal">پرداخت تاییدشده</span>
					</div>
					<ul class="kq-hours-list" style="margin-bottom:1.25rem;">
						<li><span>شماره فاکتور:</span><strong data-kq-rcp="id" dir="ltr"></strong></li>
						<li><span>نام کسب‌وکار / مالک:</span><strong data-kq-rcp="owner"></strong></li>
						<li><span>مکان مرتبط:</span><strong data-kq-rcp="place"></strong></li>
						<li><span>پکیج فعال‌شده:</span><strong data-kq-rcp="plan"></strong></li>
						<li><span>درگاه پرداخت:</span><strong data-kq-rcp="gateway"></strong></li>
						<li><span>مبلغ پرداختی:</span><strong data-kq-rcp="amount"></strong></li>
						<li><span>کد رهگیری بانکی:</span><strong data-kq-rcp="ref" dir="ltr"></strong></li>
						<li><span>تاریخ و ساعت تایید:</span><strong data-kq-rcp="date"></strong></li>
					</ul>
					<div class="kq-action-row kq-no-print" style="margin-top:0;">
						<button type="button" class="kq-btn kq-btn-primary" data-kq-trigger-print>چاپ / ذخیره PDF</button>
						<button type="button" class="kq-btn kq-btn-outline" data-kq-close-receipt>بستن</button>
					</div>
				</div>
			</div>
		<?php endif; ?>
	</div>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_offers] - Special offers & VIP promoted places.
 */
function kojaqom_shortcode_offers(): string {
	$p          = kojaqom_get_pages_content()['interactive_pages'];
	$paged      = max( 1, absint( $_GET['offers_page'] ?? 1 ) );
	$offers_url = kojaqom_get_page_url( 'offers', 'offers' );
	$q          = new WP_Query(
		array(
			'post_type'      => 'kojaqom_place',
			'post_status'    => 'publish',
			'posts_per_page' => 12,
			'paged'          => $paged,
			'meta_query'     => array(
				array(
					'key'   => '_kojaqom_is_promoted',
					'value' => '1',
				),
			),
		)
	);

	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.25rem;">
		<h1 style="margin:0 0 0.35rem;font-size:1.55rem;"><?php echo esc_html( (string) $p['offers_heading'] ); ?></h1>
		<p class="kq-muted" style="margin:0;"><?php echo esc_html( (string) $p['offers_subtitle'] ); ?></p>
	</div>
	<div class="kq-grid-3">
		<?php
		if ( $q->have_posts() ) {
			while ( $q->have_posts() ) {
				$q->the_post();
				get_template_part( 'template-parts/places/card' );
			}
			wp_reset_postdata();
		} else {
			echo '<p class="kq-muted">' . esc_html( (string) $p['offers_empty'] ) . '</p>';
		}
		?>
	</div>
	<?php if ( (int) $q->max_num_pages > 1 ) : ?>
		<div class="kq-action-row" style="margin-top:1.25rem;justify-content:center;">
			<?php for ( $i = 1; $i <= (int) $q->max_num_pages; $i++ ) : ?>
				<a class="kq-btn <?php echo $i === $paged ? 'kq-btn-primary' : 'kq-btn-outline'; ?>" href="<?php echo esc_url( add_query_arg( 'offers_page', $i, $offers_url ) ); ?>"><?php echo esc_html( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $i ) : (string) $i ); ?></a>
			<?php endfor; ?>
		</div>
	<?php endif; ?>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_advertising] - Advertising packages & lead capture.
 */
function kojaqom_shortcode_advertising(): string {
	$settings     = kojaqom_get_site_settings();
	$ad           = kojaqom_get_pages_content()['advertising'];
	$submit_url   = kojaqom_get_page_url( 'submit_place', 'submit-place' );
	$portal_url   = kojaqom_get_page_url( 'business_portal', 'business-portal' );
	$feat_price   = number_format_i18n( (int) ( $settings['featured_plan_price'] ?? 950000 ) ) . ' تومان / ماه';
	$vip_price    = number_format_i18n( (int) ( $settings['vip_plan_price'] ?? 2400000 ) ) . ' تومان / ماه';
	$active_owner = is_user_logged_in() ? kojaqom_get_owner_by_wp_user( get_current_user_id() ) : null;
	$can_checkout = $active_owner && kojaqom_is_owner_portal_active( $active_owner );

	$plans = array(
		array(
			'highlight' => false,
			'badge_cls' => '',
			'btn_cls'   => 'kq-btn-outline',
			'badge'     => (string) $ad['plan1_badge'],
			'title'     => (string) $ad['plan1_title'],
			'price'     => (string) $ad['plan1_price'],
			'desc'      => (string) $ad['plan1_desc'],
			'features'  => kojaqom_parse_lines( (string) $ad['plan1_features'] ),
			'btn'       => (string) $ad['plan1_btn'],
			'url'       => $submit_url,
		),
		array(
			'highlight' => true,
			'badge_cls' => 'kq-badge-amber',
			'btn_cls'   => 'kq-btn-primary',
			'badge'     => (string) $ad['plan2_badge'],
			'title'     => (string) $ad['plan2_title'],
			'price'     => '' !== trim( (string) $ad['plan2_price'] ) ? (string) $ad['plan2_price'] : $feat_price,
			'desc'      => (string) $ad['plan2_desc'],
			'features'  => kojaqom_parse_lines( (string) $ad['plan2_features'] ),
			'btn'       => (string) $ad['plan2_btn'],
			'url'       => $can_checkout ? ( $portal_url . '#kq-upgrade-box' ) : add_query_arg( 'plan', 'featured', $submit_url ),
		),
		array(
			'highlight' => false,
			'badge_cls' => 'kq-badge-teal',
			'btn_cls'   => 'kq-btn-primary',
			'badge'     => (string) $ad['plan3_badge'],
			'title'     => (string) $ad['plan3_title'],
			'price'     => '' !== trim( (string) $ad['plan3_price'] ) ? (string) $ad['plan3_price'] : $vip_price,
			'desc'      => (string) $ad['plan3_desc'],
			'features'  => kojaqom_parse_lines( (string) $ad['plan3_features'] ),
			'btn'       => (string) $ad['plan3_btn'],
			'url'       => $can_checkout ? ( $portal_url . '#kq-upgrade-box' ) : add_query_arg( 'plan', 'vip', $submit_url ),
		),
	);

	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.5rem;">
		<h1 style="margin:0 0 0.35rem;font-size:1.55rem;"><?php echo esc_html( (string) $ad['intro_title'] ); ?></h1>
		<p class="kq-muted" style="margin:0;"><?php echo esc_html( (string) $ad['intro_subtitle'] ); ?></p>
	</div>
	<div class="kq-ad-plans">
		<?php foreach ( $plans as $pl ) : ?>
			<div class="kq-card kq-plan-card <?php echo $pl['highlight'] ? 'kq-plan-highlight' : ''; ?>">
				<span class="kq-badge <?php echo esc_attr( $pl['badge_cls'] ); ?>"><?php echo esc_html( $pl['badge'] ); ?></span>
				<h3><?php echo esc_html( $pl['title'] ); ?></h3>
				<p class="kq-plan-price"><?php echo esc_html( $pl['price'] ); ?></p>
				<p class="kq-muted"><?php echo esc_html( $pl['desc'] ); ?></p>
				<?php if ( ! empty( $pl['features'] ) ) : ?>
					<ul class="kq-simple-list" style="margin:0.75rem 0 1.25rem;">
						<?php foreach ( $pl['features'] as $feat ) : ?>
							<li>✓ <?php echo esc_html( $feat ); ?></li>
						<?php endforeach; ?>
					</ul>
				<?php endif; ?>
				<a class="kq-btn <?php echo esc_attr( $pl['btn_cls'] ); ?>" href="<?php echo esc_url( (string) $pl['url'] ); ?>"><?php echo esc_html( $pl['btn'] ); ?></a>
			</div>
		<?php endforeach; ?>
	</div>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_bookmarks] - Saved Places list powered by localStorage + REST API.
 */
function kojaqom_shortcode_bookmarks(): string {
	$p = kojaqom_get_pages_content()['interactive_pages'];
	ob_start();
	?>
	<section class="kq-bookmarks-app" data-kq-bookmarks-root>
		<div class="kq-card" style="margin-bottom:1.25rem;display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;">
			<div>
				<h1 style="margin:0;font-size:1.55rem;"><?php echo esc_html( (string) $p['bookmarks_title'] ); ?></h1>
				<p class="kq-muted" style="margin:0.25rem 0 0;"><?php echo esc_html( (string) $p['bookmarks_subtitle'] ); ?></p>
			</div>
			<button type="button" class="kq-btn kq-btn-outline" id="kq-clear-bookmarks"><?php echo esc_html( (string) $p['bookmarks_clear_btn'] ); ?></button>
		</div>
		<div class="kq-grid-3" id="kq-bookmarks-grid"
		     data-empty-text="<?php echo esc_attr( (string) ( $p['bookmarks_empty_text'] ?? 'هنوز مکانی را نشان نکرده‌اید. از دکمه «نشان کردن» در صفحه هر مکان استفاده کنید.' ) ); ?>"
		     data-remove-label="<?php echo esc_attr( (string) ( $p['bookmarks_remove_btn'] ?? 'حذف از نشان‌شده‌ها' ) ); ?>">
			<div class="kq-card kq-muted"><?php echo esc_html( (string) $p['bookmarks_loading'] ); ?></div>
		</div>
	</section>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_contact] - Public Contact Us page wired to CRM `kojaqom_communications`.
 */
function kojaqom_shortcode_contact(): string {
	$s = kojaqom_get_site_settings();
	$c = kojaqom_get_pages_content()['contact'];
	ob_start();
	?>
	<div class="kq-portal-grid">
		<div class="kq-card">
			<h1 style="margin-top:0;font-size:1.55rem;"><?php echo esc_html( (string) $c['form_title'] ); ?></h1>
			<p class="kq-muted"><?php echo esc_html( (string) $c['form_subtitle'] ); ?></p>
			<form class="kq-form-grid" data-kq-contact-form>
				<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
				<div class="kq-field">
					<label>نام و نام خانوادگی *</label>
					<input type="text" name="name" class="kq-input" required />
				</div>
				<div class="kq-field">
					<label>شماره تماس یا ایمیل *</label>
					<input type="text" name="contact_info" dir="ltr" class="kq-input" required />
				</div>
				<div class="kq-field kq-field-full">
					<label>موضوع پیام</label>
					<input type="text" name="subject" class="kq-input" placeholder="<?php echo esc_attr( (string) $c['subject_placeholder'] ); ?>" />
				</div>
				<div class="kq-field kq-field-full">
					<label>متن پیام *</label>
					<textarea name="message" rows="4" class="kq-input" required></textarea>
				</div>
				<div class="kq-field kq-field-full">
					<?php kojaqom_render_turnstile_widget(); ?>
					<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( (string) $c['submit_btn'] ); ?></button>
					<div class="kq-form-status" data-kq-form-status></div>
				</div>
			</form>
		</div>

		<div class="kq-card">
			<h2><?php echo esc_html( (string) $c['info_title'] ); ?></h2>
			<ul class="kq-hours-list">
				<li><span><?php echo esc_html( (string) $c['phone_label'] ); ?></span><strong dir="ltr"><?php echo esc_html( (string) $s['contact_phone'] ); ?></strong></li>
				<li><span><?php echo esc_html( (string) $c['email_label'] ); ?></span><strong dir="ltr"><?php echo esc_html( (string) $s['contact_email'] ); ?></strong></li>
				<li><span><?php echo esc_html( (string) $c['city_label'] ); ?></span><strong><?php echo esc_html( (string) $c['city_value'] ); ?></strong></li>
				<li><span><?php echo esc_html( (string) $c['address_label'] ); ?></span><strong><?php echo esc_html( (string) $c['address_value'] ); ?></strong></li>
				<li><span><?php echo esc_html( (string) $c['hours_label'] ); ?></span><strong><?php echo esc_html( (string) $c['hours_value'] ); ?></strong></li>
			</ul>
		</div>
	</div>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_user_account] - Public user profile, recent reviews & bookmarks link.
 */
function kojaqom_shortcode_user_account(): string {
	$pf = kojaqom_get_pages_content()['portal_forms'];

	if ( ! is_user_logged_in() ) {
		ob_start();
		?>
		<div class="kq-card kq-portal-login">
			<h1 style="margin-top:0;font-size:1.5rem;"><?php echo esc_html( (string) $pf['account_login_title'] ); ?></h1>
			<p class="kq-muted"><?php echo esc_html( (string) $pf['account_login_subtitle'] ); ?></p>
			<?php
			wp_login_form(
				array(
					'redirect'       => kojaqom_get_page_url( 'account', 'my-account' ),
					'label_username' => 'نام کاربری یا ایمیل',
					'label_password' => 'رمز عبور',
					'label_remember' => 'مرا به خاطر بسپار',
					'label_log_in'   => 'ورود به حساب کاربری',
				)
			);
			kojaqom_render_sms_otp_box( 'account' );
			?>
			<div class="kq-login-links">
				<a href="<?php echo esc_url( wp_lostpassword_url( kojaqom_get_page_url( 'account', 'my-account' ) ) ); ?>">فراموشی رمز عبور؟</a>
				<?php if ( get_option( 'users_can_register' ) ) : ?>
					<span>•</span>
					<a href="<?php echo esc_url( wp_registration_url() ); ?>">ساخت حساب کاربری جدید</a>
				<?php endif; ?>
			</div>
		</div>
		<?php
		return (string) ob_get_clean();
	}

	$user            = wp_get_current_user();
	$mobile_notice   = '';
	if (
		isset( $_POST['kojaqom_save_account_mobile'], $_POST['_kq_mobile_nonce'] )
		&& wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['_kq_mobile_nonce'] ) ), 'kojaqom_save_account_mobile_' . $user->ID )
	) {
		$raw_mob = sanitize_text_field( wp_unslash( $_POST['kojaqom_mobile'] ?? '' ) );
		$norm    = function_exists( 'kojaqom_normalize_iran_mobile' ) ? kojaqom_normalize_iran_mobile( $raw_mob ) : '';
		if ( '' === $raw_mob ) {
			delete_user_meta( $user->ID, 'kojaqom_mobile' );
			$mobile_notice = 'شماره موبایل حساب شما حذف شد.';
		} elseif ( '' === $norm ) {
			$mobile_notice = 'شماره موبایل معتبر نیست (مثال: 09123456789).';
		} else {
			$dup = get_users(
				array(
					'meta_key'   => 'kojaqom_mobile',
					'meta_value' => $norm,
					'exclude'    => array( $user->ID ),
					'number'     => 1,
					'fields'     => 'ID',
				)
			);
			if ( ! empty( $dup ) ) {
				$mobile_notice = 'این شماره موبایل قبلاً برای حساب دیگری ثبت شده است.';
			} else {
				update_user_meta( $user->ID, 'kojaqom_mobile', $norm );
				$mobile_notice = 'شماره موبایل شما با موفقیت ذخیره شد.';
			}
		}
	}
	$saved_mobile = (string) get_user_meta( $user->ID, 'kojaqom_mobile', true );

	$comments = get_comments(
		array(
			'user_id' => $user->ID,
			'number'  => 15,
		)
	);
	$owner    = kojaqom_get_owner_by_wp_user( (int) $user->ID );
	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.25rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;">
		<div>
			<h1 style="margin:0;font-size:1.55rem;"><?php echo esc_html( (string) $pf['account_greeting_prefix'] ); ?> <?php echo esc_html( $user->display_name ); ?></h1>
			<p class="kq-muted" style="margin:0.25rem 0 0;"><?php echo esc_html( $user->user_email ); ?></p>
		</div>
		<div class="kq-action-row" style="margin-top:0;">
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( kojaqom_get_page_url( 'bookmarks', 'bookmarks' ) ); ?>">نشان‌شده‌ها</a>
			<?php if ( $owner ) : ?>
				<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( kojaqom_get_page_url( 'business_portal', 'business-portal' ) ); ?>">ورود به پنل کسب‌وکار</a>
			<?php endif; ?>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( wp_logout_url( home_url( '/' ) ) ); ?>">خروج</a>
		</div>
	</div>

	<?php if ( ! user_can( $user->ID, 'manage_options' ) && function_exists( 'kojaqom_is_sms_ready' ) && kojaqom_is_sms_ready() ) : ?>
		<div class="kq-card" style="margin-bottom:1.25rem;">
			<h3 style="margin-top:0;">شماره موبایل جهت ورود پیامکی (OTP)</h3>
			<form method="post" class="kq-inline-reply" style="flex-wrap:wrap;">
				<?php wp_nonce_field( 'kojaqom_save_account_mobile_' . $user->ID, '_kq_mobile_nonce' ); ?>
				<input type="hidden" name="kojaqom_save_account_mobile" value="1" />
				<input type="tel" name="kojaqom_mobile" dir="ltr" class="kq-input" style="max-width:240px;" value="<?php echo esc_attr( $saved_mobile ); ?>" placeholder="09123456789" />
				<button type="submit" class="kq-btn kq-btn-primary">ذخیره شماره موبایل</button>
				<?php if ( '' !== $mobile_notice ) : ?>
					<span class="kq-form-status"><?php echo esc_html( $mobile_notice ); ?></span>
				<?php endif; ?>
			</form>
		</div>
	<?php endif; ?>

	<div class="kq-card">
		<h3><?php echo esc_html( (string) $pf['account_reviews_heading'] ); ?></h3>
		<?php if ( empty( $comments ) ) : ?>
			<p class="kq-muted"><?php echo esc_html( (string) $pf['account_reviews_empty'] ); ?></p>
		<?php else : ?>
			<ul class="kq-simple-list">
				<?php foreach ( $comments as $c ) : ?>
					<li>
						<a href="<?php echo esc_url( get_permalink( (int) $c->comment_post_ID ) ); ?>"><?php echo esc_html( get_the_title( (int) $c->comment_post_ID ) ); ?></a>
						<span class="kq-muted"><?php echo esc_html( wp_trim_words( $c->comment_content, 12 ) ); ?></span>
					</li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
	</div>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_brand_profile] - Verified Qom Brands & Multi-Branch Showcase.
 */
function kojaqom_shortcode_brand_profile(): string {
	global $wpdb;
	$t           = kojaqom_get_tables();
	$p           = kojaqom_get_pages_content()['interactive_pages'];
	$brands_url  = kojaqom_get_page_url( 'brands', 'brands' );
	$owner_id    = isset( $_GET['owner_id'] ) ? absint( $_GET['owner_id'] ) : 0;
	$brand_q     = isset( $_GET['brand_q'] ) ? sanitize_text_field( wp_unslash( $_GET['brand_q'] ) ) : '';
	$brands_page = max( 1, absint( $_GET['brands_page'] ?? 1 ) );
	$per_page    = 12;
	$total_pages = 1;

	if ( $owner_id > 0 ) {
		$owners = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d AND verified = 1", $owner_id ) );
	} else {
		if ( '' !== $brand_q ) {
			$like        = '%' . $wpdb->esc_like( $brand_q ) . '%';
			$total_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['owners']} WHERE verified = 1 AND (brand_name LIKE %s OR name LIKE %s)", $like, $like ) );
			$total_pages = max( 1, (int) ceil( $total_count / $per_page ) );
			$brands_page = min( $brands_page, $total_pages );
			$owners      = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT * FROM {$t['owners']} WHERE verified = 1 AND (brand_name LIKE %s OR name LIKE %s) ORDER BY id DESC LIMIT %d OFFSET %d",
					$like,
					$like,
					$per_page,
					( $brands_page - 1 ) * $per_page
				)
			);
		} else {
			$total_count = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['owners']} WHERE verified = 1" );
			$total_pages = max( 1, (int) ceil( $total_count / $per_page ) );
			$brands_page = min( $brands_page, $total_pages );
			$owners      = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT * FROM {$t['owners']} WHERE verified = 1 ORDER BY id DESC LIMIT %d OFFSET %d",
					$per_page,
					( $brands_page - 1 ) * $per_page
				)
			);
		}
	}

	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.25rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;">
		<div>
			<h1 style="margin:0 0 0.35rem;font-size:1.55rem;"><?php echo esc_html( (string) $p['brands_heading'] ); ?></h1>
			<p class="kq-muted" style="margin:0;"><?php echo esc_html( (string) $p['brands_subtitle'] ); ?></p>
		</div>
		<?php if ( $owner_id > 0 ) : ?>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( $brands_url ); ?>">مشاهده همه برندها</a>
		<?php else : ?>
			<form method="get" action="<?php echo esc_url( $brands_url ); ?>" class="kq-inline-reply" style="margin:0;">
				<input type="search" name="brand_q" class="kq-input" value="<?php echo esc_attr( $brand_q ); ?>" placeholder="جستجوی نام برند یا مالک..." style="min-width:210px;" />
				<button type="submit" class="kq-btn kq-btn-primary">جستجو</button>
				<?php if ( '' !== $brand_q ) : ?>
					<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( $brands_url ); ?>">پاک‌سازی</a>
				<?php endif; ?>
			</form>
		<?php endif; ?>
	</div>
	<?php
	if ( empty( $owners ) ) {
		echo '<div class="kq-card"><p class="kq-muted">' . esc_html( (string) $p['brands_empty'] ) . '</p></div>';
		return (string) ob_get_clean();
	}

	echo '<div class="kq-grid-3">';
	foreach ( $owners as $o ) {
		$branches_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['branches']} WHERE owner_id = %d AND status = 'active'", (int) $o->id ) );
		$places         = get_posts(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => 'publish',
				'posts_per_page' => 5,
				'meta_query'     => array( array( 'key' => '_kojaqom_owner_id', 'value' => (int) $o->id ) ),
			)
		);
		?>
		<article class="kq-card">
			<span class="kq-badge kq-badge-teal"><?php echo esc_html( kojaqom_label( 'plan', (string) $o->plan_type ) ); ?> • <?php echo esc_html( (string) $p['brands_verified_suffix'] ); ?></span>
			<h3 style="margin:0.65rem 0 0.3rem;"><?php echo esc_html( $o->brand_name ?: $o->name ); ?></h3>
			<p class="kq-muted"><?php echo esc_html( (string) $p['brands_manager_prefix'] ); ?> <?php echo esc_html( $o->name ); ?> — <?php echo esc_html( number_format_i18n( $branches_count ) ); ?> <?php echo esc_html( (string) $p['brands_branch_suffix'] ); ?></p>
			<?php if ( ! empty( $places ) ) : ?>
				<ul class="kq-simple-list">
					<?php foreach ( $places as $pl ) : ?>
						<li><a href="<?php echo esc_url( get_permalink( $pl ) ); ?>"><?php echo esc_html( get_the_title( $pl ) ); ?></a></li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
		</article>
		<?php
	}
	echo '</div>';
	if ( 0 === $owner_id && $total_pages > 1 ) {
		echo '<div class="kq-action-row" style="margin-top:1.25rem;justify-content:center;">';
		for ( $i = 1; $i <= $total_pages; $i++ ) {
			$args = array( 'brands_page' => $i );
			if ( '' !== $brand_q ) {
				$args['brand_q'] = $brand_q;
			}
			$cls = $i === $brands_page ? 'kq-btn-primary' : 'kq-btn-outline';
			$lbl = function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $i ) : (string) $i;
			echo '<a class="kq-btn ' . esc_attr( $cls ) . '" href="' . esc_url( add_query_arg( $args, $brands_url ) ) . '">' . esc_html( $lbl ) . '</a>';
		}
		echo '</div>';
	}
	return (string) ob_get_clean();
}

/**
 * [kojaqom_about] - Fully editable About page rendered from System Management.
 */
function kojaqom_shortcode_about(): string {
	$sp    = kojaqom_get_pages_content()['static_pages'];
	$stats = kojaqom_parse_pairs( (string) $sp['about_stats'] );

	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.5rem;">
		<span class="kq-badge kq-badge-teal"><?php echo esc_html( (string) $sp['about_badge'] ); ?></span>
		<h1 style="margin:0.75rem 0 0.35rem;font-size:1.6rem;"><?php echo esc_html( (string) $sp['about_title'] ); ?></h1>
		<p class="kq-muted"><?php echo esc_html( (string) $sp['about_subtitle'] ); ?></p>
		<div class="kq-prose" style="margin-top:1rem;">
			<?php echo wp_kses_post( (string) $sp['about_body'] ); ?>
		</div>
	</div>
	<?php if ( ! empty( $stats ) ) : ?>
		<div class="kq-grid-3">
			<?php foreach ( $stats as $st ) : ?>
				<div class="kq-card">
					<h3 style="margin:0 0 0.35rem;color:var(--kq-primary);"><?php echo esc_html( $st[0] ); ?></h3>
					<p class="kq-muted" style="margin:0;"><?php echo esc_html( $st[1] ); ?></p>
				</div>
			<?php endforeach; ?>
		</div>
	<?php endif; ?>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_guide] - Fully editable User Guide & FAQs page rendered from System Management.
 */
function kojaqom_shortcode_guide(): string {
	$sp   = kojaqom_get_pages_content()['static_pages'];
	$faqs = kojaqom_parse_pairs( (string) $sp['guide_faqs'] );

	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.5rem;">
		<span class="kq-badge kq-badge-teal"><?php echo esc_html( (string) $sp['guide_badge'] ); ?></span>
		<h1 style="margin:0.75rem 0 0.35rem;font-size:1.6rem;"><?php echo esc_html( (string) $sp['guide_title'] ); ?></h1>
		<p class="kq-muted" style="margin:0;"><?php echo esc_html( (string) $sp['guide_subtitle'] ); ?></p>
	</div>

	<div class="kq-grid-3" style="margin-bottom:1.5rem;">
		<div class="kq-card">
			<h3><?php echo esc_html( (string) $sp['guide_step1_title'] ); ?></h3>
			<p class="kq-muted"><?php echo esc_html( (string) $sp['guide_step1_desc'] ); ?></p>
		</div>
		<div class="kq-card">
			<h3><?php echo esc_html( (string) $sp['guide_step2_title'] ); ?></h3>
			<p class="kq-muted"><?php echo esc_html( (string) $sp['guide_step2_desc'] ); ?></p>
		</div>
		<div class="kq-card">
			<h3><?php echo esc_html( (string) $sp['guide_step3_title'] ); ?></h3>
			<p class="kq-muted"><?php echo esc_html( (string) $sp['guide_step3_desc'] ); ?></p>
		</div>
	</div>

	<?php if ( ! empty( $faqs ) ) : ?>
		<div class="kq-card">
			<h3>سوالات متداول</h3>
			<div class="kq-reviews-list">
				<?php foreach ( $faqs as $faq ) : ?>
					<div class="kq-review-card">
						<strong><?php echo esc_html( $faq[0] ); ?></strong>
						<p class="kq-muted" style="margin:0.4rem 0 0;"><?php echo esc_html( $faq[1] ); ?></p>
					</div>
				<?php endforeach; ?>
			</div>
		</div>
	<?php endif; ?>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_terms] - Fully editable Terms & Privacy Rules page rendered from System Management.
 */
function kojaqom_shortcode_terms(): string {
	$sp    = kojaqom_get_pages_content()['static_pages'];
	$rules = kojaqom_parse_lines( (string) $sp['terms_rules'] );

	ob_start();
	?>
	<div class="kq-card">
		<span class="kq-badge kq-badge-teal"><?php echo esc_html( (string) $sp['terms_badge'] ); ?></span>
		<h1 style="margin:0.75rem 0 0.35rem;font-size:1.6rem;"><?php echo esc_html( (string) $sp['terms_title'] ); ?></h1>
		<p class="kq-muted"><?php echo esc_html( (string) $sp['terms_subtitle'] ); ?></p>
		<h3 style="margin-top:1.5rem;"><?php echo esc_html( (string) $sp['terms_heading'] ); ?></h3>
		<?php if ( ! empty( $rules ) ) : ?>
			<ol style="padding-right:1.25rem;display:grid;gap:0.75rem;margin-top:0.75rem;">
				<?php foreach ( $rules as $rule ) : ?>
					<li><?php echo esc_html( $rule ); ?></li>
				<?php endforeach; ?>
			</ol>
		<?php endif; ?>
	</div>
	<?php
	return (string) ob_get_clean();
}
