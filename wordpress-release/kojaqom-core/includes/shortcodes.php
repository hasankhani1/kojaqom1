<?php
/**
 * 13 Production Shortcodes for KojaQom Core (fully driven by System Management Pages CMS):
 * [kojaqom_online_businesses], [kojaqom_map], [kojaqom_submit_place],
 * [kojaqom_business_portal], [kojaqom_offers], [kojaqom_advertising],
 * [kojaqom_bookmarks], [kojaqom_contact], [kojaqom_user_account],
 * [kojaqom_brand_profile], [kojaqom_about], [kojaqom_guide], [kojaqom_terms].
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_shortcode( 'kojaqom_online_businesses', 'kojaqom_shortcode_online_businesses' );
add_shortcode( 'kojaqom_map', 'kojaqom_shortcode_map' );
add_shortcode( 'kojaqom_submit_place', 'kojaqom_shortcode_submit_place' );
add_shortcode( 'kojaqom_business_portal', 'kojaqom_shortcode_business_portal' );
add_shortcode( 'kojaqom_offers', 'kojaqom_shortcode_offers' );
add_shortcode( 'kojaqom_advertising', 'kojaqom_shortcode_advertising' );
add_shortcode( 'kojaqom_bookmarks', 'kojaqom_shortcode_bookmarks' );
add_shortcode( 'kojaqom_contact', 'kojaqom_shortcode_contact' );
add_shortcode( 'kojaqom_user_account', 'kojaqom_shortcode_user_account' );
add_shortcode( 'kojaqom_user_tickets', 'kojaqom_shortcode_user_tickets' );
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
function kojaqom_render_sms_otp_box( string $context = 'portal', string $redirect_to = '' ): void {
	if ( ! function_exists( 'kojaqom_is_sms_ready' ) || ! kojaqom_is_sms_ready() ) {
		return;
	}
	$ctx  = 'account' === $context ? 'account' : 'portal';
	$hint = 'account' === $ctx
		? 'شماره موبایل ثبت‌شده در حساب کاربری خود را وارد کنید تا کد ۶ رقمی ارسال شود.'
		: 'شماره موبایل ثبت‌شده در پرونده کسب‌وکار خود را وارد کنید تا کد ۶ رقمی ارسال شود.';
	?>
	<div class="kq-otp-box" data-kq-otp-login data-otp-context="<?php echo esc_attr( $ctx ); ?>"<?php echo '' !== $redirect_to ? ' data-otp-redirect="' . esc_attr( esc_url_raw( $redirect_to ) ) . '"' : ''; ?> style="margin-top:1.25rem;padding-top:1.1rem;border-top:1px solid var(--kq-border);">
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
		<div class="kq-form-status" role="status" aria-live="polite" data-kq-otp-status style="margin-top:0.45rem;"></div>
	</div>
	<?php
}

/**
 * Helper: Render tabbed Citizen Login + Native Registration UI (independent of WP `users_can_register`).
 */
function kojaqom_render_citizen_auth_tabs( string $redirect_url, string $login_btn_label = 'ورود به حساب کاربری' ): void {
	$default_tab = ( isset( $_GET['mode'] ) && 'register' === sanitize_key( wp_unslash( $_GET['mode'] ) ) ) ? 'register' : 'login';
	?>
	<div class="kq-auth-tabs" data-kq-auth-tabs>
		<div class="kq-dir-switch" role="tablist" aria-label="ورود یا ثبت‌نام کاربر عادی" style="margin-bottom:1rem;">
			<button type="button" role="tab" class="kq-dir-tab <?php echo 'login' === $default_tab ? 'is-active' : ''; ?>" data-kq-auth-tab="login" aria-selected="<?php echo 'login' === $default_tab ? 'true' : 'false'; ?>">ورود به حساب کاربری</button>
			<button type="button" role="tab" class="kq-dir-tab <?php echo 'register' === $default_tab ? 'is-active' : ''; ?>" data-kq-auth-tab="register" aria-selected="<?php echo 'register' === $default_tab ? 'true' : 'false'; ?>">ثبت‌نام سریع کاربر عادی</button>
		</div>

		<div data-kq-auth-panel="login" <?php echo 'login' === $default_tab ? '' : 'hidden'; ?>>
			<?php
			wp_login_form(
				array(
					'redirect'       => $redirect_url,
					'label_username' => 'نام کاربری یا ایمیل',
					'label_password' => 'رمز عبور',
					'label_remember' => 'مرا به خاطر بسپار',
					'label_log_in'   => $login_btn_label,
				)
			);
			kojaqom_render_sms_otp_box( 'account', $redirect_url );
			?>
		</div>

		<div data-kq-auth-panel="register" <?php echo 'register' === $default_tab ? '' : 'hidden'; ?>>
			<p class="kq-muted" style="margin:0 0 0.85rem;font-size:0.88rem;">در کمتر از ۳۰ ثانیه حساب کاربری بسازید تا بتوانید تیکت پشتیبانی و گزارش تخلف ثبت کنید یا دیدگاه‌های خود را مدیریت نمایید.</p>
			<form class="kq-form-grid" data-kq-register-form>
				<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
				<input type="hidden" name="redirect_to" value="<?php echo esc_attr( esc_url_raw( $redirect_url ) ); ?>" />
				<div class="kq-field kq-field-full">
					<label>نام و نام خانوادگی *</label>
					<input type="text" name="name" class="kq-input" required minlength="2" placeholder="مثلاً: علی محمدی" />
				</div>
				<div class="kq-field kq-field-full">
					<label>نشانی ایمیل *</label>
					<input type="email" name="email" dir="ltr" class="kq-input" required placeholder="name@example.com" />
				</div>
				<div class="kq-field">
					<label>رمز عبور (حداقل ۸ کاراکتر) *</label>
					<input type="password" name="password" dir="ltr" class="kq-input" required minlength="8" autocomplete="new-password" placeholder="حداقل ۸ کاراکتر" />
				</div>
				<div class="kq-field">
					<label>شماره موبایل (اختیاری)</label>
					<input type="tel" name="mobile" dir="ltr" class="kq-input" placeholder="09123456789" />
				</div>
				<div class="kq-field-full"><?php kojaqom_render_turnstile_widget(); ?></div>
				<div class="kq-field-full">
					<button type="submit" class="kq-btn kq-btn-primary" style="width:100%;">ساخت حساب کاربری و ورود</button>
					<div class="kq-form-status" role="status" aria-live="polite" data-kq-form-status style="margin-top:0.5rem;"></div>
				</div>
			</form>
		</div>
	</div>
	<?php
}

/**
 * [kojaqom_online_businesses] - Dedicated showcase directory for Qom Online Businesses (separate from physical places).
 */
function kojaqom_shortcode_online_businesses(): string {
	$pages_c     = kojaqom_get_pages_content();
	$ip          = $pages_c['interactive_pages'];
	$ex          = $pages_c['explore'];
	$dir_url     = kojaqom_get_page_url( 'online_businesses', 'online-businesses' );
	$places_url  = get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' );
	$submit_url  = add_query_arg( 'type', 'online_business', kojaqom_get_page_url( 'submit_place', 'submit-place' ) );
	$ads_url     = add_query_arg( 'tab', 'online', kojaqom_get_page_url( 'advertising', 'advertising' ) );

	$q_val        = isset( $_GET['ob_q'] ) ? sanitize_text_field( wp_unslash( $_GET['ob_q'] ) ) : '';
	$cat_val      = isset( $_GET['ob_cat'] ) ? sanitize_title( wp_unslash( $_GET['ob_cat'] ) ) : '';
	$scope_val    = isset( $_GET['ob_scope'] ) ? sanitize_key( wp_unslash( $_GET['ob_scope'] ) ) : '';
	$vip_val      = ! empty( $_GET['ob_vip'] );
	$offer_val    = ! empty( $_GET['ob_offer'] );
	$verified_val = ! empty( $_GET['ob_verified'] );
	$sort_val     = isset( $_GET['ob_sort'] ) ? sanitize_key( wp_unslash( $_GET['ob_sort'] ) ) : 'featured';
	$paged        = max( 1, absint( $_GET['ob_page'] ?? 1 ) );

	$meta_query = array(
		'relation' => 'AND',
		array(
			'key'   => '_kojaqom_place_type',
			'value' => 'online_business',
		),
	);
	if ( in_array( $scope_val, array( 'qom_only', 'qom_and_iran', 'digital_service' ), true ) ) {
		$meta_query[] = array(
			'key'   => '_kojaqom_delivery_scope',
			'value' => $scope_val,
		);
	}
	if ( $vip_val ) {
		$meta_query[] = array(
			'key'   => '_kojaqom_is_promoted',
			'value' => '1',
		);
	}

	$args = array(
		'post_type'      => 'kojaqom_place',
		'post_status'    => 'publish',
		'posts_per_page' => 12,
		'paged'          => $paged,
		'meta_query'     => $meta_query,
	);
	$blk_ids      = function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ? kojaqom_get_hidden_or_blocked_place_ids() : array();
	$restrict_ids = null;

	if ( $offer_val && function_exists( 'kojaqom_get_tables' ) ) {
		global $wpdb;
		$t         = kojaqom_get_tables();
		$offer_ids = array_map(
			'intval',
			(array) $wpdb->get_col(
				$wpdb->prepare(
					"SELECT DISTINCT place_id FROM {$t['offers']} WHERE status = 'active' AND expires_at >= %s",
					current_time( 'mysql' )
				)
			)
		);
		$restrict_ids = $offer_ids;
	}
	if ( $verified_val && function_exists( 'kojaqom_get_tables' ) ) {
		global $wpdb;
		$t           = kojaqom_get_tables();
		$ver_ids     = array_map(
			'intval',
			(array) $wpdb->get_col(
				"SELECT DISTINCT p.ID FROM {$wpdb->posts} p
				 LEFT JOIN {$wpdb->postmeta} pm_b ON pm_b.post_id = p.ID AND pm_b.meta_key = '_kojaqom_blue_tick'
				 LEFT JOIN {$wpdb->postmeta} pm_o ON pm_o.post_id = p.ID AND pm_o.meta_key = '_kojaqom_owner_id'
				 LEFT JOIN {$t['owners']} o ON o.id = CAST(pm_o.meta_value AS UNSIGNED)
				 WHERE p.post_type = 'kojaqom_place' AND p.post_status = 'publish'
				   AND (pm_b.meta_value = '1' OR (o.verified = 1 AND o.is_blocked = 0))"
			)
		);
		$restrict_ids = null === $restrict_ids ? $ver_ids : array_values( array_intersect( $restrict_ids, $ver_ids ) );
	}

	if ( null !== $restrict_ids ) {
		if ( ! empty( $blk_ids ) ) {
			$restrict_ids = array_values( array_diff( $restrict_ids, $blk_ids ) );
		}
		$args['post__in'] = empty( $restrict_ids ) ? array( 0 ) : $restrict_ids;
	} elseif ( ! empty( $blk_ids ) ) {
		$args['post__not_in'] = $blk_ids;
	}
	if ( '' !== $q_val ) {
		$args['s'] = $q_val;
	}
	if ( '' !== $cat_val ) {
		$args['tax_query'] = array(
			array(
				'taxonomy' => 'place_category',
				'field'    => 'slug',
				'terms'    => $cat_val,
			),
		);
	}

	if ( 'rating' === $sort_val ) {
		$args['meta_query']['kq_rating_sort'] = array(
			'relation' => 'OR',
			'kq_r_val' => array(
				'key'     => '_kojaqom_rating',
				'compare' => 'EXISTS',
				'type'    => 'DECIMAL(3,2)',
			),
			'kq_r_nil' => array(
				'key'     => '_kojaqom_rating',
				'compare' => 'NOT EXISTS',
			),
		);
		$args['orderby'] = array( 'kq_r_val' => 'DESC', 'date' => 'DESC' );
	} elseif ( 'newest' === $sort_val ) {
		$args['orderby'] = 'date';
		$args['order']   = 'DESC';
	} else {
		$args['meta_query']['kq_feat_sort'] = array(
			'relation' => 'OR',
			'kq_f_val' => array(
				'key'     => '_kojaqom_is_featured',
				'compare' => 'EXISTS',
				'type'    => 'NUMERIC',
			),
			'kq_f_nil' => array(
				'key'     => '_kojaqom_is_featured',
				'compare' => 'NOT EXISTS',
			),
		);
		$args['orderby'] = array( 'kq_f_val' => 'DESC', 'date' => 'DESC' );
	}

	$query       = new WP_Query( $args );
	$has_filters = ( '' !== $q_val || '' !== $cat_val || '' !== $scope_val || $vip_val || $offer_val || $verified_val || 'featured' !== $sort_val );

	ob_start();
	?>
	<div class="kq-dir-switch" role="navigation" aria-label="تفکیک کسب‌وکارهای حضوری و آنلاین">
		<a class="kq-dir-tab" href="<?php echo esc_url( $places_url ); ?>">مکان‌ها و کسب‌وکارهای حضوری قم</a>
		<a class="kq-dir-tab is-active" href="<?php echo esc_url( $dir_url ); ?>" aria-current="page">کسب‌وکارهای آنلاین قم</a>
	</div>

	<div class="kq-card kq-online-hero-card" style="margin-bottom:1.25rem;display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;">
		<div>
			<span class="kq-badge kq-badge-indigo">بخش اختصاصی آنلاین قم</span>
			<h1 style="margin:0.45rem 0 0.25rem;font-size:1.55rem;"><?php echo esc_html( (string) ( $ip['online_dir_heading'] ?? 'کسب‌وکارها و فروشگاه‌های آنلاین شهر قم' ) ); ?></h1>
			<p class="kq-muted" style="margin:0;">
				<?php echo esc_html( (string) ( $ip['online_dir_subtitle'] ?? 'معرفی فروشگاه‌های اینترنتی، پیج‌های اینستاگرام، کانال‌های ایتا/تلگرام و خدمات غیرحضوری معتبر در قم' ) ); ?>
				— <strong><?php echo esc_html( number_format_i18n( (int) $query->found_posts ) ); ?> کسب‌وکار آنلاین</strong>
			</p>
		</div>
		<div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
			<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( $submit_url ); ?>">+ ثبت کسب‌وکار آنلاین شما</a>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( $ads_url ); ?>">تعرفه‌های ویژه آنلاین</a>
		</div>
	</div>

	<form class="kq-filter-bar kq-card" method="get" action="<?php echo esc_url( $dir_url ); ?>">
		<input type="search" name="ob_q" class="kq-input" value="<?php echo esc_attr( $q_val ); ?>" placeholder="جستجوی نام فروشگاه آنلاین، پیج یا خدمت..." />
		<select name="ob_cat" class="kq-select">
			<option value=""><?php echo esc_html( (string) $ex['all_cats_label'] ); ?></option>
			<?php kojaqom_render_category_options( $cat_val ); ?>
		</select>
		<select name="ob_scope" class="kq-select">
			<option value="">همه محدوده‌های ارسال و خدمات</option>
			<option value="qom_only" <?php selected( $scope_val, 'qom_only' ); ?>>ارسال درون‌شهری قم</option>
			<option value="qom_and_iran" <?php selected( $scope_val, 'qom_and_iran' ); ?>>ارسال به قم و سراسر کشور</option>
			<option value="digital_service" <?php selected( $scope_val, 'digital_service' ); ?>>خدمات آنلاین و غیرحضوری</option>
		</select>
		<select name="ob_sort" class="kq-select">
			<option value="featured" <?php selected( $sort_val, 'featured' ); ?>><?php echo esc_html( (string) $ex['sort_featured'] ); ?></option>
			<option value="rating" <?php selected( $sort_val, 'rating' ); ?>><?php echo esc_html( (string) $ex['sort_rating'] ); ?></option>
			<option value="newest" <?php selected( $sort_val, 'newest' ); ?>><?php echo esc_html( (string) $ex['sort_newest'] ); ?></option>
		</select>
		<label class="kq-check-inline">
			<input type="checkbox" name="ob_vip" value="1" <?php checked( $vip_val ); ?> />
			<span>ویژه آنلاین (VIP)</span>
		</label>
		<label class="kq-check-inline">
			<input type="checkbox" name="ob_offer" value="1" <?php checked( $offer_val ); ?> />
			<span>دارای تخفیف فعال</span>
		</label>
		<label class="kq-check-inline">
			<input type="checkbox" name="ob_verified" value="1" <?php checked( $verified_val ); ?> />
			<span>تاییدشده (تیک آبی)</span>
		</label>
		<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( (string) $ex['filter_btn'] ); ?></button>
		<?php if ( $has_filters ) : ?>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( $dir_url ); ?>"><?php echo esc_html( (string) $ex['reset_btn'] ); ?></a>
		<?php endif; ?>
	</form>

	<?php if ( $query->have_posts() ) : ?>
		<div class="kq-grid-3">
			<?php
			while ( $query->have_posts() ) {
				$query->the_post();
				get_template_part( 'template-parts/places/card' );
			}
			wp_reset_postdata();
			?>
		</div>
		<?php if ( (int) $query->max_num_pages > 1 ) : ?>
			<div class="kq-action-row" style="margin-top:1.25rem;justify-content:center;">
				<?php
				for ( $i = 1; $i <= (int) $query->max_num_pages; $i++ ) {
					$pargs = array_filter(
						array(
							'ob_q'        => $q_val,
							'ob_cat'      => $cat_val,
							'ob_scope'    => $scope_val,
							'ob_sort'     => 'featured' !== $sort_val ? $sort_val : '',
							'ob_vip'      => $vip_val ? '1' : '',
							'ob_offer'    => $offer_val ? '1' : '',
							'ob_verified' => $verified_val ? '1' : '',
							'ob_page'     => $i,
						),
						static function ( $v ) {
							return '' !== $v;
						}
					);
					$cls = $i === $paged ? 'kq-btn-primary' : 'kq-btn-outline';
					$lbl = function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $i ) : (string) $i;
					echo '<a class="kq-btn ' . esc_attr( $cls ) . '" href="' . esc_url( add_query_arg( $pargs, $dir_url ) ) . '">' . esc_html( $lbl ) . '</a>';
				}
				?>
			</div>
		<?php endif; ?>
	<?php else : ?>
		<div class="kq-card">
			<h3 style="margin-top:0;"><?php echo esc_html( (string) ( $ip['online_dir_empty'] ?? 'کسب‌وکار آنلاینی با این فیلترها پیدا نشد.' ) ); ?></h3>
			<p class="kq-muted">می‌توانید فیلترها را پاک‌سازی کنید یا کسب‌وکار آنلاین خود را به رایگان در کجاقم ثبت نمایید.</p>
			<div class="kq-action-row">
				<?php if ( $has_filters ) : ?>
					<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( $dir_url ); ?>"><?php echo esc_html( (string) $ex['reset_btn'] ); ?></a>
				<?php endif; ?>
				<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( $submit_url ); ?>">+ ثبت رایگان کسب‌وکار آنلاین</a>
			</div>
		</div>
	<?php endif; ?>
	<?php
	return (string) ob_get_clean();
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
	$preset_type = isset( $_GET['type'] ) ? sanitize_key( wp_unslash( $_GET['type'] ) ) : 'business';
	if ( ! in_array( $preset_type, array( 'business', 'online_business', 'landmark', 'service' ), true ) ) {
		$preset_type = 'business';
	}
	$is_preset_online = ( 'online_business' === $preset_type );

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
				<input id="kq-sub-name" name="business_name" type="text" required class="kq-input" placeholder="مثال: کافه سنتی گذر خان یا فروشگاه آنلاین سوهان قم" />
			</div>
			<div class="kq-field">
				<label for="kq-sub-type">نوع فعالیت / مکان *</label>
				<select id="kq-sub-type" name="place_type" class="kq-select" data-kq-place-type-toggle>
					<option value="business" <?php selected( $preset_type, 'business' ); ?>>کسب‌وکار / فروشگاه / رستوران (حضوری)</option>
					<option value="online_business" <?php selected( $preset_type, 'online_business' ); ?>>کسب‌وکار آنلاین قم (فروشگاه اینترنتی / پیج / بدون مغازه)</option>
					<option value="landmark" <?php selected( $preset_type, 'landmark' ); ?>>جاذبه گردشگری / تاریخی</option>
					<option value="service" <?php selected( $preset_type, 'service' ); ?>>خدمات شهری / هتل / درمانی</option>
				</select>
			</div>
			<div class="kq-field">
				<label for="kq-sub-cat">دسته‌بندی *</label>
				<select id="kq-sub-cat" name="category" class="kq-select">
					<?php kojaqom_render_category_options(); ?>
				</select>
			</div>
			<div class="kq-field">
				<label for="kq-sub-hood">محله در قم <span data-kq-hood-req><?php echo $is_preset_online ? '(اختیاری)' : '*'; ?></span></label>
				<select id="kq-sub-hood" name="neighborhood" class="kq-select">
					<option value="" <?php selected( $is_preset_online, true ); ?>>سراسر شهر قم (بدون نیاز به محله خاص)</option>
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
			<div class="kq-field kq-field-full kq-online-fields-box" data-kq-online-fields <?php echo $is_preset_online ? '' : 'hidden'; ?>>
				<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.5rem;">
					<strong>مشخصات کسب‌وکار آنلاین قم</strong>
					<span class="kq-muted" style="font-size:0.82rem;">وارد کردن حداقل یکی از کانال‌های زیر برای تایید کسب‌وکار آنلاین الزامی است.</span>
				</div>
				<div class="kq-form-grid">
					<div class="kq-field kq-field-full">
						<label for="kq-sub-delivery-scope">نحوه ارسال / محدوده ارائه خدمت</label>
						<select id="kq-sub-delivery-scope" name="delivery_scope" class="kq-select">
							<option value="qom_only">ارسال درون‌شهری قم</option>
							<option value="qom_and_iran">ارسال به قم و سراسر کشور</option>
							<option value="digital_service">خدمات آنلاین و غیرحضوری</option>
						</select>
					</div>
					<div class="kq-field">
						<label for="kq-sub-website">وب‌سایت یا فروشگاه اینترنتی</label>
						<input id="kq-sub-website" name="website" type="url" dir="ltr" class="kq-input" placeholder="https://example.ir" />
					</div>
					<div class="kq-field">
						<label for="kq-sub-instagram">آیدی اینستاگرام</label>
						<input id="kq-sub-instagram" name="instagram" type="text" dir="ltr" class="kq-input" placeholder="qom_shop" />
					</div>
					<div class="kq-field">
						<label for="kq-sub-eitaa">کانال یا آیدی ایتا</label>
						<input id="kq-sub-eitaa" name="eitaa" type="text" dir="ltr" class="kq-input" placeholder="qom_shop" />
					</div>
					<div class="kq-field">
						<label for="kq-sub-telegram">کانال یا آیدی تلگرام</label>
						<input id="kq-sub-telegram" name="telegram" type="text" dir="ltr" class="kq-input" placeholder="qom_shop" />
					</div>
				</div>
			</div>
			<div class="kq-field kq-field-full">
				<label for="kq-sub-address" data-kq-address-label><?php echo $is_preset_online ? 'آدرس حضوری / محل تحویل حضوری (اختیاری)' : 'نشانی دقیق *'; ?></label>
				<input id="kq-sub-address" name="address" type="text" <?php echo $is_preset_online ? '' : 'required'; ?> class="kq-input" placeholder="<?php echo esc_attr( $is_preset_online ? 'اختیاری — در صورت داشتن دفتر، کارگاه یا محل تحویل حضوری وارد کنید' : 'قم، محله، خیابان، پلاک' ); ?>" />
			</div>
			<div class="kq-field kq-field-full" data-kq-online-physical-toggle-wrap <?php echo $is_preset_online ? '' : 'hidden'; ?>>
				<label class="kq-check-inline">
					<input type="checkbox" name="has_physical_address" value="1" data-kq-online-physical-toggle />
					<span>آدرس حضوری دارم و می‌خواهم موقعیت آن روی نقشه قم ثبت شود (اختیاری)</span>
				</label>
			</div>
			<div class="kq-field kq-field-full" data-kq-physical-map-field <?php echo $is_preset_online ? 'hidden' : ''; ?>>
				<label>انتخاب موقعیت روی نقشه قم (کلیک یا جابه‌جایی نشانگر)</label>
				<div class="kq-map-canvas" style="height:260px;" data-kq-pin-picker data-lat-input="kq-sub-lat" data-lng-input="kq-sub-lng"></div>
				<div style="display:flex;gap:0.75rem;margin-top:0.5rem;">
					<input id="kq-sub-lat" name="lat" type="text" dir="ltr" class="kq-input" value="34.6416" readonly />
					<input id="kq-sub-lng" name="lng" type="text" dir="ltr" class="kq-input" value="50.8789" readonly />
				</div>
			</div>
			<div class="kq-field kq-field-full">
				<label for="kq-sub-desc">معرفی کوتاه، محصولات و خدمات</label>
				<textarea id="kq-sub-desc" name="description" rows="4" class="kq-input"></textarea>
			</div>
			<div class="kq-field kq-field-full">
				<?php kojaqom_render_turnstile_widget(); ?>
				<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( (string) $pf['submit_btn_label'] ); ?></button>
				<div class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></div>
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
			<div class="kq-login-business-cta">
				<p class="kq-muted" style="margin:0 0 0.55rem;font-size:0.88rem;">هنوز کسب‌وکار خود را در کجاقم ثبت نکرده‌اید؟</p>
				<a class="kq-btn kq-btn-outline" style="width:100%;" href="<?php echo esc_url( kojaqom_get_page_url( 'submit_place', 'submit-place' ) ); ?>">ثبت‌نام صاحبان کسب‌وکار و ایجاد کسب‌وکار ←</a>
			</div>
		</div>
		<?php
		return (string) ob_get_clean();
	}

	global $wpdb;
	$t     = kojaqom_get_tables();
	$user  = wp_get_current_user();
	$owner = kojaqom_get_owner_by_wp_user( (int) $user->ID );

	if ( $owner && function_exists( 'kojaqom_is_owner_blocked' ) && kojaqom_is_owner_blocked( $owner ) ) {
		$owner_id   = (int) $owner->id;
		$portal_url = kojaqom_get_page_url( 'business_portal', 'business-portal' );
		$pub_notice = trim( (string) ( $owner->public_block_notice ?? '' ) );
		$all_places = get_posts(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => array( 'publish', 'pending', 'draft' ),
				'posts_per_page' => 50,
				'meta_query'     => array(
					array(
						'key'   => '_kojaqom_owner_id',
						'value' => $owner_id,
					),
				),
			)
		);
		$tk_page  = max( 1, absint( $_GET['kq_tp'] ?? 1 ) );
		$tk_pp    = 10;
		$tk_total = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['tickets']} WHERE owner_id = %d", $owner_id ) );
		$tk_pages = max( 1, (int) ceil( $tk_total / $tk_pp ) );
		$tk_page  = min( $tk_page, $tk_pages );
		$tickets  = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['tickets']} WHERE owner_id = %d ORDER BY id DESC LIMIT %d OFFSET %d", $owner_id, $tk_pp, ( $tk_page - 1 ) * $tk_pp ) );

		ob_start();
		?>
		<div class="kq-portal kq-portal-locked">
			<header class="kq-portal-header kq-card kq-locked-header">
				<div>
					<div style="display:flex;flex-wrap:wrap;gap:0.45rem;align-items:center;">
						<span class="kq-badge kq-badge-danger">🔒 پنل قفل‌شده (مسدودیت موقت)</span>
						<span class="kq-badge kq-badge-teal">بخش تیکت پشتیبانی: باز</span>
					</div>
					<h1 style="margin:0.55rem 0 0.25rem;font-size:1.5rem;"><?php echo esc_html( $owner->brand_name ?: $owner->name ); ?></h1>
					<p class="kq-muted" style="margin:0;">دسترسی مدیریت و نمایش عمومی کسب‌وکار شما تا پایان بررسی مدیریت متوقف شده است.</p>
				</div>
				<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( wp_logout_url( home_url( '/' ) ) ); ?>"><?php echo esc_html( (string) $pf['portal_logout_btn'] ); ?></a>
			</header>

			<div class="kq-card kq-lock-banner" style="margin-bottom:1.25rem;">
				<h2 style="margin:0 0 0.45rem;font-size:1.15rem;color:#991b1b;">حساب کسب‌وکار شما توسط مدیریت کجاقم قفل شده است</h2>
				<p style="margin:0 0 0.65rem;">
					<?php
					echo esc_html(
						'' !== $pub_notice
							? $pub_notice
							: 'به دلیل بررسی گزارش تخلف یا مغایرت با قوانین سامانه، دسترسی بخش‌های ویرایش اطلاعات، گالری، شعب، تخفیف‌ها، پاسخ به نظرات و خرید پکیج به‌صورت موقت قفل شده و نمایش عمومی صفحه کسب‌وکار متوقف گردیده است.'
					);
					?>
				</p>
				<p class="kq-muted" style="margin:0 0 0.85rem;font-size:0.88rem;">بخش تیکت پشتیبانی برای ثبت توضیحات، ارائه مستندات و درخواست رفع مسدودیت همچنان برای شما باز است.</p>
				<div class="kq-lock-modules">
					<span class="kq-lock-chip is-locked">🔒 ویرایش اطلاعات و گالری</span>
					<span class="kq-lock-chip is-locked">🔒 مدیریت شعب و تخفیف‌ها</span>
					<span class="kq-lock-chip is-locked">🔒 پاسخ به دیدگاه‌ها</span>
					<span class="kq-lock-chip is-locked">🔒 خرید و ارتقای پکیج</span>
					<span class="kq-lock-chip is-open">✓ تیکت پشتیبانی و درخواست بازبینی</span>
				</div>
			</div>

			<div class="kq-card" id="kq-portal-ticket-box">
				<h3 style="margin-top:0;">ارسال تیکت پیگیری و درخواست رفع مسدودیت</h3>
				<form class="kq-form-grid" data-kq-portal-ticket>
					<input type="text" name="subject" class="kq-input kq-field-full" required placeholder="موضوع تیکت (مثلاً: ارائه توضیحات و درخواست بازگشایی پنل کسب‌وکار)" />
					<select name="category" class="kq-select">
						<option value="unblock_appeal" selected>درخواست رفع مسدودیت و بررسی تخلف</option>
						<option value="technical">پشتیبانی فنی</option>
						<option value="billing">پیگیری مالی</option>
					</select>
					<select name="priority" class="kq-select">
						<option value="normal">اولویت عادی</option>
					</select>
					<?php if ( ! empty( $all_places ) ) : ?>
						<select name="place_id" class="kq-select kq-field-full">
							<option value="0">— مربوط به کدام کسب‌وکار؟ (اختیاری) —</option>
							<?php foreach ( $all_places as $pl ) : ?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>"><?php echo esc_html( get_the_title( $pl ) ); ?></option>
							<?php endforeach; ?>
						</select>
					<?php endif; ?>
					<textarea name="body" rows="4" class="kq-input kq-field-full" required placeholder="توضیحات، اصلاحات انجام‌شده یا درخواست خود را جهت بررسی تیم مدیریت بنویسید..."></textarea>
					<div class="kq-field-full" style="display:flex;gap:0.75rem;align-items:center;flex-wrap:wrap;">
						<button type="submit" class="kq-btn kq-btn-primary">ارسال تیکت به مدیریت</button>
						<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
					</div>
				</form>

				<?php if ( ! empty( $tickets ) ) : ?>
					<h4 style="margin-top:1.5rem;">تیکت‌ها و تاریخچه گفتگوهای شما</h4>
					<div class="kq-ticket-list">
						<?php foreach ( $tickets as $tk ) :
							$t_msgs = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['ticket_messages']} WHERE ticket_id = %d ORDER BY id ASC", (int) $tk->id ) );
							?>
							<details class="kq-ticket-thread" open>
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
											<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
										</form>
									<?php endif; ?>
								</div>
							</details>
						<?php endforeach; ?>
					</div>
					<?php if ( $tk_pages > 1 ) : ?>
						<div class="kq-action-row" style="margin-top:0.75rem;">
							<?php for ( $i = 1; $i <= $tk_pages; $i++ ) : ?>
								<a class="kq-btn <?php echo $i === $tk_page ? 'kq-btn-primary' : 'kq-btn-outline'; ?>" href="<?php echo esc_url( add_query_arg( array( 'kq_tp' => $i ), $portal_url ) ); ?>"><?php echo esc_html( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $i ) : (string) $i ); ?></a>
							<?php endfor; ?>
						</div>
					<?php endif; ?>
				<?php endif; ?>
			</div>
		</div>
		<?php
		return (string) ob_get_clean();
	}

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

	$views_analytics = function_exists( 'kojaqom_get_owner_views_analytics' )
		? kojaqom_get_owner_views_analytics( $place_ids )
		: array( 'views_today' => 0, 'views_7d' => 0, 'views_30d' => 0, 'daily_14' => array(), 'per_place' => array() );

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

	$owner_offers = $owner_id > 0
		? $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['offers']} WHERE owner_id = %d ORDER BY id DESC LIMIT 30", $owner_id ) )
		: array();

	$settings          = kojaqom_get_site_settings();
	$feat_price        = (int) ( $settings['featured_plan_price'] ?? 950000 );
	$vip_price         = (int) ( $settings['vip_plan_price'] ?? 2400000 );
	$online_feat_price = (int) ( $settings['online_featured_plan_price'] ?? 650000 );
	$online_vip_price  = (int) ( $settings['online_vip_plan_price'] ?? 1650000 );
	$paid_flag         = isset( $_GET['kq_paid'] ) ? sanitize_text_field( wp_unslash( $_GET['kq_paid'] ) ) : '';
	$paid_ref          = isset( $_GET['kq_ref'] ) ? sanitize_text_field( wp_unslash( $_GET['kq_ref'] ) ) : '';

	$biz_mode       = function_exists( 'kojaqom_get_owner_business_mode' )
		? kojaqom_get_owner_business_mode( $owner_id, $all_places )
		: array( 'is_online_only' => false, 'has_online' => false, 'has_physical' => true );
	$is_online_only = ! empty( $biz_mode['is_online_only'] );
	$physical_only  = array_values(
		array_filter(
			$all_places,
			static function ( $pl ): bool {
				return ! ( function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( (int) $pl->ID ) );
			}
		)
	);

	$plan_matrix = function_exists( 'kojaqom_get_plan_entitlements' ) ? kojaqom_get_plan_entitlements() : array();
	$owner_ent   = function_exists( 'kojaqom_get_owner_effective_entitlements' )
		? kojaqom_get_owner_effective_entitlements( $owner_id, $is_online_only )
		: array(
			'duration_days'          => 30,
			'max_gallery'            => 8,
			'max_branches'           => $is_online_only ? 0 : 3,
			'max_offers'             => 2,
			'can_reply_reviews'      => 1,
			'can_urgent_ticket'      => 1,
			'has_gold_tick'          => 0,
			'has_blue_tick_included' => 0,
		);

	$owner_blue_tick = ( 1 === (int) ( $owner->verified ?? 0 ) ) || ! empty( $owner_ent['has_blue_tick_included'] );
	$owner_gold_tick = ! empty( $owner_ent['has_gold_tick'] );
	$max_offers_any  = (int) ( $owner_ent['max_offers'] ?? 0 );
	foreach ( $all_places as $pl_chk ) {
		if ( function_exists( 'kojaqom_get_place_ticks' ) ) {
			$ptk = kojaqom_get_place_ticks( (int) $pl_chk->ID );
			if ( ! empty( $ptk['blue'] ) ) {
				$owner_blue_tick = true;
			}
			if ( ! empty( $ptk['gold'] ) ) {
				$owner_gold_tick = true;
			}
		}
		if ( function_exists( 'kojaqom_get_place_plan_entitlements' ) ) {
			$p_ent_chk      = kojaqom_get_place_plan_entitlements( (int) $pl_chk->ID );
			$max_offers_any = max( $max_offers_any, (int) ( $p_ent_chk['max_offers'] ?? 0 ) );
		}
	}

	$format_tier_btn = static function ( string $tier_key, string $base_title, int $price ) use ( $plan_matrix ): string {
		$cfg   = $plan_matrix[ $tier_key ] ?? array();
		$days  = max( 1, (int) ( $cfg['duration_days'] ?? 30 ) );
		$extras = array();
		if ( ! empty( $cfg['has_gold_tick'] ) ) {
			$extras[] = 'تیک طلایی';
		}
		if ( ! empty( $cfg['has_blue_tick_included'] ) ) {
			$extras[] = 'تیک آبی';
		}
		$days_txt = function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $days ) : (string) $days;
		$extra_str = ! empty( $extras ) ? ( ' + ' . implode( ' و ', $extras ) ) : '';
		return sprintf( '%s (%s روزه%s) — %s تومان', $base_title, $days_txt, $extra_str, number_format_i18n( $price ) );
	};

	$fa_num = static function ( int $n ): string {
		return function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $n ) : (string) $n;
	};

	$active_offers_count = 0;
	$now_ts              = current_time( 'timestamp' );
	foreach ( (array) $owner_offers as $oo ) {
		if ( 'active' === (string) $oo->status && strtotime( (string) $oo->expires_at ) >= $now_ts ) {
			++$active_offers_count;
		}
	}

	ob_start();
	?>
	<div class="kq-portal">
		<?php if ( '1' === $paid_flag ) : ?>
			<div class="kq-alert kq-alert-success">
				پرداخت شما با موفقیت تایید شد و پکیج تبلیغاتی کسب‌وکار شما بر اساس مدت و دسترسی‌های پلن انتخابی فعال گردید.
				<?php if ( '' !== $paid_ref ) : ?>
					<strong>کد رهگیری بانکی: <span dir="ltr"><?php echo esc_html( $paid_ref ); ?></span></strong>
				<?php endif; ?>
			</div>
		<?php elseif ( '0' === $paid_flag ) : ?>
			<div class="kq-alert kq-alert-warn">پرداخت تکمیل نشد یا توسط کاربر لغو گردید. در صورت کسر وجه، مبلغ ظرف ۷۲ ساعت به حساب شما بازمی‌گردد.</div>
		<?php endif; ?>

		<header class="kq-portal-header kq-card">
			<div>
				<div style="display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;">
					<span class="kq-badge kq-badge-teal"><?php echo esc_html( kojaqom_label( 'plan', (string) $owner->plan_type ) ); ?></span>
					<?php if ( $is_online_only ) : ?>
						<span class="kq-badge kq-badge-indigo">پنل اختصاصی کسب‌وکار آنلاین</span>
					<?php elseif ( ! empty( $biz_mode['has_online'] ) && ! empty( $biz_mode['has_physical'] ) ) : ?>
						<span class="kq-badge kq-badge-indigo">حضوری + آنلاین</span>
					<?php endif; ?>
					<?php if ( $owner_blue_tick ) : ?>
						<span class="kq-badge kq-badge-blue">✓ تاییدشده (تیک آبی)</span>
					<?php endif; ?>
					<?php if ( $owner_gold_tick ) : ?>
						<span class="kq-badge kq-badge-gold">★ نشان طلایی ویژه</span>
					<?php endif; ?>
					<?php if ( ! empty( $owner->plan_expires_at ) ) : ?>
						<span class="kq-badge">انقضای پکیج: <?php echo esc_html( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $owner->plan_expires_at ) : substr( (string) $owner->plan_expires_at, 0, 10 ) ); ?></span>
					<?php endif; ?>
				</div>
				<h1 style="margin:0.5rem 0 0.25rem;font-size:1.55rem;"><?php echo esc_html( $owner->brand_name ?: $owner->name ); ?></h1>
				<p class="kq-muted" style="margin:0;">
					<?php
					echo esc_html(
						$is_online_only
							? 'در پنل اختصاصی کسب‌وکار آنلاین می‌توانید لینک سایت و شبکه‌های اجتماعی، محدوده ارسال، ساعات پاسخگویی، گالری نمونه کارها، تخفیف‌های زمان‌دار، پاسخ به نظرات مشتریان و پکیج‌های ویژه آنلاین را مدیریت کنید.'
							: (string) $pf['portal_notice_text']
					);
					?>
				</p>
				<div class="kq-plan-perks-strip">
					<span>سقف گالری: <strong><?php echo esc_html( $fa_num( (int) ( $owner_ent['max_gallery'] ?? 0 ) ) ); ?></strong> تصویر</span>
					<span>تخفیف فعال: <strong><?php echo esc_html( $fa_num( $max_offers_any ) ); ?></strong> عدد</span>
					<?php if ( ! $is_online_only ) : ?>
						<span>سقف شعب: <strong><?php echo esc_html( $fa_num( (int) ( $owner_ent['max_branches'] ?? 0 ) ) ); ?></strong> شعبه</span>
					<?php endif; ?>
					<span>پاسخ به دیدگاه: <strong><?php echo ! empty( $owner_ent['can_reply_reviews'] ) ? 'فعال' : 'نیاز به ارتقا'; ?></strong></span>
					<span>تیکت فوری: <strong><?php echo ! empty( $owner_ent['can_urgent_ticket'] ) ? 'فعال' : 'عادی'; ?></strong></span>
				</div>
			</div>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( wp_logout_url( home_url( '/' ) ) ); ?>"><?php echo esc_html( (string) $pf['portal_logout_btn'] ); ?></a>
		</header>

		<nav class="kq-portal-nav" aria-label="دسترسی سریع بخش‌های پنل کسب‌وکار">
			<?php if ( ! empty( $all_places ) ) : ?>
				<a href="#kq-portal-views">آمار بازدید</a>
				<a href="#kq-upgrade-box">ارتقای پلن</a>
			<?php endif; ?>
			<a href="#kq-portal-places"><?php echo esc_html( $is_online_only ? 'کسب‌وکارهای آنلاین' : 'مکان‌ها و شعب' ); ?></a>
			<a href="#kq-portal-ticket-box">تیکت پشتیبانی</a>
			<?php if ( ! empty( $all_places ) ) : ?>
				<a href="#kq-portal-offers">تخفیف‌ها</a>
			<?php endif; ?>
			<a href="#kq-portal-reviews">دیدگاه مشتریان</a>
			<?php if ( ! empty( $campaigns ) ) : ?>
				<a href="#kq-portal-campaigns">کمپین‌ها</a>
			<?php endif; ?>
			<?php if ( ! empty( $payments ) ) : ?>
				<a href="#kq-portal-payments">فاکتورها و پرداخت‌ها</a>
			<?php endif; ?>
		</nav>

		<div class="kq-kpi-grid <?php echo $is_online_only ? 'kq-kpi-grid-3' : ''; ?>">
			<div class="kq-kpi-card"><span><?php echo esc_html( $is_online_only ? 'بازدید کل واقعی صفحه کسب‌وکار' : (string) $pf['portal_kpi_views'] ); ?></span><strong><?php echo esc_html( number_format_i18n( (int) $stats->views ) ); ?></strong></div>
			<div class="kq-kpi-card"><span><?php echo esc_html( (string) $pf['portal_kpi_phones'] ); ?></span><strong><?php echo esc_html( number_format_i18n( (int) $stats->phones ) ); ?></strong></div>
			<?php if ( ! $is_online_only ) : ?>
				<div class="kq-kpi-card"><span><?php echo esc_html( (string) $pf['portal_kpi_maps'] ); ?></span><strong><?php echo esc_html( number_format_i18n( (int) $stats->maps ) ); ?></strong></div>
			<?php endif; ?>
			<div class="kq-kpi-card"><span><?php echo esc_html( $is_online_only ? 'کلیک سایت و شبکه‌های اجتماعی' : (string) $pf['portal_kpi_social'] ); ?></span><strong><?php echo esc_html( number_format_i18n( (int) $stats->social ) ); ?></strong></div>
		</div>

		<?php if ( ! empty( $all_places ) ) :
			$daily_14 = (array) ( $views_analytics['daily_14'] ?? array() );
			$max_day  = 1;
			foreach ( $daily_14 as $d_pt ) {
				$max_day = max( $max_day, (int) ( $d_pt['views'] ?? 0 ) );
			}
			$per_place_stats = (array) ( $views_analytics['per_place'] ?? array() );
			?>
			<section id="kq-portal-views" class="kq-card kq-views-panel kq-portal-section" style="margin-bottom:1.25rem;">
				<div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.85rem;">
					<div>
						<h3 style="margin:0 0 0.2rem;">آمار بازدید واقعی صفحات کسب‌وکار شما</h3>
						<p class="kq-muted" style="margin:0;font-size:0.84rem;">بازدیدهای واقعی کاربران با حذف خودکار ربات‌ها و بازدیدهای تکراری در بازه ۳۰ دقیقه‌ای ثبت می‌شوند.</p>
					</div>
					<div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
						<span class="kq-badge kq-badge-teal">امروز: <strong><?php echo esc_html( number_format_i18n( (int) ( $views_analytics['views_today'] ?? 0 ) ) ); ?></strong></span>
						<span class="kq-badge">۷ روز گذشته: <strong><?php echo esc_html( number_format_i18n( (int) ( $views_analytics['views_7d'] ?? 0 ) ) ); ?></strong></span>
						<span class="kq-badge">۳۰ روز گذشته: <strong><?php echo esc_html( number_format_i18n( (int) ( $views_analytics['views_30d'] ?? 0 ) ) ); ?></strong></span>
					</div>
				</div>

				<?php if ( ! empty( $daily_14 ) ) : ?>
					<div class="kq-views-chart" aria-label="نمودار بازدید واقعی ۱۴ روز اخیر">
						<?php foreach ( $daily_14 as $d_pt ) :
							$v_cnt = (int) ( $d_pt['views'] ?? 0 );
							$pct   = $v_cnt > 0 ? max( 10, (int) round( ( $v_cnt / $max_day ) * 100 ) ) : 4;
							?>
							<div class="kq-views-bar-col" title="<?php echo esc_attr( (string) ( $d_pt['full'] ?? '' ) . ': ' . number_format_i18n( $v_cnt ) . ' بازدید واقعی' ); ?>">
								<span class="kq-views-bar-val"><?php echo esc_html( $v_cnt > 0 ? $fa_num( $v_cnt ) : '' ); ?></span>
								<div class="kq-views-bar-track">
									<div class="kq-views-bar-fill <?php echo $v_cnt > 0 ? 'has-val' : ''; ?>" style="height:<?php echo esc_attr( (string) $pct ); ?>%;"></div>
								</div>
								<span class="kq-views-bar-lbl"><?php echo esc_html( (string) ( $d_pt['label'] ?? '' ) ); ?></span>
							</div>
						<?php endforeach; ?>
					</div>
				<?php endif; ?>

				<div style="overflow-x:auto;margin-top:0.95rem;">
					<table class="kq-table">
						<thead>
							<tr>
								<th>صفحه کسب‌وکار</th>
								<th>بازدید کل واقعی</th>
								<th>امروز</th>
								<th>۳۰ روز اخیر</th>
								<th>کلیک تماس</th>
								<th><?php echo esc_html( $is_online_only ? 'کلیک سایت/شبکه' : 'نقشه / شبکه' ); ?></th>
								<th>مقالات وبلاگ متصل</th>
							</tr>
						</thead>
						<tbody>
							<?php foreach ( $all_places as $pl_st ) :
								$pst        = $per_place_stats[ (int) $pl_st->ID ] ?? array( 'views_total' => 0, 'views_today' => 0, 'views_30d' => 0, 'phones' => 0, 'maps' => 0, 'social' => 0 );
								$rel_raw_st = (string) get_post_meta( $pl_st->ID, '_kojaqom_related_blog_ids', true );
								$rel_cnt_st = count( array_filter( array_map( 'absint', explode( ',', $rel_raw_st ) ) ) );
								?>
								<tr>
									<td><a class="kq-link" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( get_permalink( $pl_st ) ); ?>"><?php echo esc_html( get_the_title( $pl_st ) ); ?></a></td>
									<td><strong><?php echo esc_html( number_format_i18n( (int) $pst['views_total'] ) ); ?></strong></td>
									<td><?php echo esc_html( number_format_i18n( (int) $pst['views_today'] ) ); ?></td>
									<td><?php echo esc_html( number_format_i18n( (int) $pst['views_30d'] ) ); ?></td>
									<td><?php echo esc_html( number_format_i18n( (int) $pst['phones'] ) ); ?></td>
									<td><?php echo esc_html( number_format_i18n( $is_online_only ? (int) $pst['social'] : ( (int) $pst['maps'] + (int) $pst['social'] ) ) ); ?></td>
									<td>
										<span><?php echo esc_html( $fa_num( $rel_cnt_st ) ); ?> مطلب</span>
										<button type="button" class="kq-btn kq-btn-outline" style="padding:0.2rem 0.55rem;font-size:0.76rem;margin-right:0.35rem;" data-kq-request-blog-link="<?php echo esc_attr( (string) $pl_st->ID ); ?>" data-place-title="<?php echo esc_attr( get_the_title( $pl_st ) ); ?>">درخواست اتصال وبلاگ</button>
									</td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
				</div>
			</section>
		<?php endif; ?>

		<?php if ( ! empty( $all_places ) ) :
			$available_gws   = function_exists( 'kojaqom_get_available_payment_gateways' ) ? kojaqom_get_available_payment_gateways() : array();
			$default_gw      = sanitize_key( (string) ( $settings['default_payment_gateway'] ?? 'zarinpal' ) );
			$gw_label_text   = ! empty( $available_gws ) ? implode( ' / ', array_values( $available_gws ) ) : 'زرین‌پال / زیبال';
			$first_pl        = $all_places[0];
			$first_is_online = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( (int) $first_pl->ID );
			$init_up_title   = $first_is_online
				? 'ارتقای پکیج تبلیغاتی کسب‌وکارهای آنلاین قم'
				: 'ارتقای آنلاین پکیج تبلیغاتی و پین طلایی نقشه قم';
			$init_up_sub     = $first_is_online
				? sprintf( 'کسب‌وکار آنلاین مورد نظر را انتخاب کرده و پکیج ویژه بخش آنلاین را از طریق (%s) فعال کنید.', $gw_label_text )
				: sprintf( 'مکان مورد نظر را انتخاب کرده و پکیج تبلیغاتی را به صورت آنلاین (%s) فعال کنید.', $gw_label_text );
			$init_feat_lbl   = $first_is_online
				? $format_tier_btn( 'online_featured', 'ارتقا به برگزیده آنلاین', $online_feat_price )
				: $format_tier_btn( 'physical_featured', 'ارتقا به برگزیده', $feat_price );
			$init_vip_lbl    = $first_is_online
				? $format_tier_btn( 'online_vip', '★ ارتقا به VIP آنلاین', $online_vip_price )
				: $format_tier_btn( 'physical_vip', '★ ارتقا به VIP + پین طلایی نقشه', $vip_price );
			?>
			<div id="kq-upgrade-box" class="kq-card kq-upgrade-box kq-portal-section" style="margin-bottom:1.25rem;" data-kq-checkout-box data-gw-label="<?php echo esc_attr( $gw_label_text ); ?>">
				<div class="kq-upgrade-head">
					<div>
						<h3 style="margin:0 0 0.25rem;" data-kq-upgrade-title><?php echo esc_html( $init_up_title ); ?></h3>
						<p class="kq-muted" style="margin:0;" data-kq-upgrade-sub><?php echo esc_html( $init_up_sub ); ?></p>
					</div>
					<div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
						<select id="kq-checkout-place-id" class="kq-select" style="max-width:260px;">
							<?php
							$today_chk_str = function_exists( 'current_time' ) ? current_time( 'Y-m-d' ) : gmdate( 'Y-m-d' );
							$today_chk_ts  = strtotime( $today_chk_str . ' 00:00:00' );
							foreach ( $all_places as $pl ) :
								$opt_online    = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( (int) $pl->ID );
								$opt_feat_lbl  = $opt_online
									? $format_tier_btn( 'online_featured', 'ارتقا به برگزیده آنلاین', $online_feat_price )
									: $format_tier_btn( 'physical_featured', 'ارتقا به برگزیده', $feat_price );
								$opt_vip_lbl   = $opt_online
									? $format_tier_btn( 'online_vip', '★ ارتقا به VIP آنلاین', $online_vip_price )
									: $format_tier_btn( 'physical_vip', '★ ارتقا به VIP + پین طلایی نقشه', $vip_price );
								$opt_exp_raw   = trim( (string) get_post_meta( (int) $pl->ID, '_kojaqom_promotion_expires_at', true ) );
								$opt_is_vip    = '1' === (string) get_post_meta( (int) $pl->ID, '_kojaqom_is_promoted', true );
								$opt_is_feat   = '1' === (string) get_post_meta( (int) $pl->ID, '_kojaqom_is_featured', true );
								$opt_plan      = 'free';
								$opt_days_left = 0;
								$opt_exp_fa    = '';
								if ( '' !== $opt_exp_raw && $opt_exp_raw >= $today_chk_str && ( $opt_is_vip || $opt_is_feat ) ) {
									$opt_plan      = $opt_is_vip ? 'vip' : 'featured';
									$opt_exp_ts    = strtotime( $opt_exp_raw . ' 23:59:59' );
									$opt_days_left = ( false !== $opt_exp_ts && false !== $today_chk_ts ) ? max( 0, (int) floor( ( $opt_exp_ts - $today_chk_ts ) / DAY_IN_SECONDS ) ) : 0;
									$opt_exp_fa    = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( $opt_exp_raw, false, true ) : $opt_exp_raw;
								}
								?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>"
									data-place-type="<?php echo $opt_online ? 'online_business' : 'physical'; ?>"
									data-feat-label="<?php echo esc_attr( $opt_feat_lbl ); ?>"
									data-vip-label="<?php echo esc_attr( $opt_vip_lbl ); ?>"
									data-active-plan="<?php echo esc_attr( $opt_plan ); ?>"
									data-plan-exp="<?php echo esc_attr( $opt_exp_fa ); ?>"
									data-days-left="<?php echo esc_attr( (string) $opt_days_left ); ?>">
									<?php echo esc_html( get_the_title( $pl ) . ( $opt_online ? ' (آنلاین)' : '' ) ); ?>
								</option>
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
				<p class="kq-muted" data-kq-checkout-plan-info style="margin:0.55rem 0 0;font-size:0.86rem;" hidden></p>
				<div class="kq-upgrade-actions">
					<button type="button" class="kq-btn kq-btn-outline" data-kq-checkout-plan="featured"><?php echo esc_html( $init_feat_lbl ); ?></button>
					<button type="button" class="kq-btn kq-btn-amber" data-kq-checkout-plan="vip"><?php echo esc_html( $init_vip_lbl ); ?></button>
					<span class="kq-form-status" role="status" aria-live="polite" data-kq-checkout-status></span>
				</div>
			</div>
		<?php else : ?>
			<div class="kq-card" style="margin-bottom:1.25rem;">
				<h3 style="margin:0 0 0.25rem;">ابتدا کسب‌وکار خود را متصل کنید</h3>
				<p class="kq-muted" style="margin:0 0 0.75rem;">برای فعال‌سازی پکیج‌های ویژه و نمایش آمار بازدید، ابتدا کسب‌وکار حضوری یا آنلاین خود را ثبت کنید یا درخواست ثبت مالکیت آن را تایید نمایید.</p>
				<div class="kq-action-row" style="margin-top:0;">
					<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( kojaqom_get_page_url( 'submit_place', 'submit-place' ) ); ?>">ثبت کسب‌وکار حضوری</a>
					<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( add_query_arg( 'type', 'online_business', kojaqom_get_page_url( 'submit_place', 'submit-place' ) ) ); ?>">ثبت کسب‌وکار آنلاین قم</a>
				</div>
			</div>
		<?php endif; ?>

		<div class="kq-portal-grid">
			<div id="kq-portal-places" class="kq-card kq-portal-section">
				<h3><?php echo esc_html( $is_online_only ? 'کسب‌وکارهای آنلاین متصل به حساب شما' : (string) $pf['portal_places_heading'] ); ?></h3>
				<?php if ( empty( $places ) ) : ?>
					<p class="kq-muted">مکانی به حساب شما متصل نیست.</p>
				<?php else : ?>
					<div class="kq-ticket-list">
						<?php foreach ( $places as $pl ) :
							$pl_type        = (string) ( get_post_meta( $pl->ID, '_kojaqom_place_type', true ) ?: 'business' );
							$pl_is_online   = ( 'online_business' === $pl_type );
							$pl_scope       = (string) get_post_meta( $pl->ID, '_kojaqom_delivery_scope', true );
							$pl_ent         = function_exists( 'kojaqom_get_place_plan_entitlements' ) ? kojaqom_get_place_plan_entitlements( (int) $pl->ID ) : $owner_ent;
							$pl_max_gallery = max( 0, (int) ( $pl_ent['max_gallery'] ?? 8 ) );
							$pl_views_val   = (int) ( ( $views_analytics['per_place'][ (int) $pl->ID ]['views_total'] ?? 0 ) );
							$pl_vis_status  = function_exists( 'kojaqom_get_place_visibility_status' ) ? kojaqom_get_place_visibility_status( (int) $pl->ID ) : 'public';
							$pl_vis_notice  = trim( (string) get_post_meta( (int) $pl->ID, '_kojaqom_visibility_notice', true ) );
							$pl_hide_until  = trim( (string) get_post_meta( (int) $pl->ID, '_kojaqom_hidden_until', true ) );
							?>
							<details class="kq-ticket-thread">
								<summary>
									<span style="display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:wrap;">
										<strong><?php echo esc_html( get_the_title( $pl ) ); ?></strong>
										<?php
										if ( function_exists( 'kojaqom_render_place_ticks_html' ) ) {
											echo kojaqom_render_place_ticks_html( (int) $pl->ID, 'sm' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
										}
										?>
									</span>
									<span style="display:inline-flex;gap:0.35rem;align-items:center;flex-wrap:wrap;">
										<span class="kq-badge kq-badge-teal"><?php echo esc_html( number_format_i18n( $pl_views_val ) . ' بازدید واقعی' ); ?></span>
										<?php if ( $pl_is_online ) : ?>
											<span class="kq-badge kq-badge-indigo">آنلاین</span>
										<?php endif; ?>
										<?php if ( 'page_blocked' === $pl_vis_status ) : ?>
											<span class="kq-badge kq-badge-danger">⛔ صفحه نمایشی مسدود</span>
										<?php elseif ( 'temp_hidden' === $pl_vis_status ) : ?>
											<span class="kq-badge kq-badge-amber">👁 مخفی موقت</span>
										<?php endif; ?>
										<span class="kq-badge"><?php echo 'publish' === $pl->post_status ? 'منتشرشده • ویرایش' : 'در انتظار تایید'; ?></span>
									</span>
								</summary>
								<div class="kq-ticket-body">
									<?php if ( 'page_blocked' === $pl_vis_status || 'temp_hidden' === $pl_vis_status ) : ?>
										<div class="kq-alert <?php echo 'page_blocked' === $pl_vis_status ? 'kq-lock-banner' : 'kq-alert-warn'; ?>" style="margin-bottom:0.75rem;">
											<?php if ( 'page_blocked' === $pl_vis_status ) : ?>
												⛔ صفحه نمایشی عمومی این کسب‌وکار توسط مدیریت مسدود شده است (پنل شما همچنان باز است و می‌توانید اطلاعات را ویرایش یا تیکت ارسال کنید).
											<?php else : ?>
												👁 این کسب‌وکار موقتاً از نمایش عمومی مخفی شده است<?php echo '' !== $pl_hide_until ? ' (تا تاریخ ' . esc_html( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( $pl_hide_until ) : $pl_hide_until ) . ')' : ''; ?>. پنل مدیریت شما فعال است.
											<?php endif; ?>
											<?php if ( '' !== $pl_vis_notice ) : ?>
												<div style="margin-top:0.35rem;font-weight:500;">توضیح مدیریت: <?php echo esc_html( $pl_vis_notice ); ?></div>
											<?php endif; ?>
										</div>
									<?php endif; ?>
									<div style="margin-bottom:0.75rem;display:flex;gap:0.5rem;flex-wrap:wrap;">
										<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( get_permalink( $pl ) ); ?>">مشاهده صفحه عمومی ↗</a>
										<button type="button" class="kq-btn kq-btn-outline" data-kq-request-blog-link="<?php echo esc_attr( (string) $pl->ID ); ?>" data-place-title="<?php echo esc_attr( get_the_title( $pl ) ); ?>">درخواست اتصال مطالب وبلاگ به این صفحه</button>
									</div>
									<form class="kq-form-grid" data-kq-portal-edit-place="<?php echo esc_attr( (string) $pl->ID ); ?>">
										<input type="tel" name="phone" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_phone', true ) ); ?>" placeholder="شماره تماس / پشتیبانی" />
										<input type="url" name="website" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_website', true ) ); ?>" placeholder="وب‌سایت / فروشگاه اینترنتی" />
										<input type="text" name="instagram" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_instagram', true ) ); ?>" placeholder="آیدی اینستاگرام" />
										<input type="text" name="eitaa" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_eitaa', true ) ); ?>" placeholder="آیدی ایتا" />
										<input type="text" name="telegram" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_telegram', true ) ); ?>" placeholder="آیدی تلگرام" />
										<input type="tel" name="whatsapp" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) get_post_meta( $pl->ID, '_kojaqom_whatsapp', true ) ); ?>" placeholder="شماره واتساپ (989...)" />
										<?php if ( $pl_is_online || '' !== $pl_scope ) : ?>
											<select name="delivery_scope" class="kq-select kq-field-full">
												<option value="">محدوده ارسال آنلاین (اختیاری)</option>
												<option value="qom_only" <?php selected( $pl_scope, 'qom_only' ); ?>>ارسال درون‌شهری قم</option>
												<option value="qom_and_iran" <?php selected( $pl_scope, 'qom_and_iran' ); ?>>ارسال به قم و سراسر کشور</option>
												<option value="digital_service" <?php selected( $pl_scope, 'digital_service' ); ?>>خدمات آنلاین و غیرحضوری</option>
											</select>
										<?php endif; ?>
										<?php
										$pl_addr_raw   = trim( (string) get_post_meta( $pl->ID, '_kojaqom_address', true ) );
										$pl_addr_val   = ( $pl_is_online && 'فعالیت آنلاین در شهر قم' === $pl_addr_raw ) ? '' : $pl_addr_raw;
										$pl_has_map    = $pl_is_online && '1' === (string) get_post_meta( $pl->ID, '_kojaqom_has_physical_address', true ) && '' !== $pl_addr_val;
										$pl_lat        = (string) ( get_post_meta( $pl->ID, '_kojaqom_lat', true ) ?: '34.6416' );
										$pl_lng        = (string) ( get_post_meta( $pl->ID, '_kojaqom_lng', true ) ?: '50.8789' );
										$pl_hood_terms = wp_get_post_terms( $pl->ID, 'place_neighborhood', array( 'fields' => 'slugs' ) );
										$pl_hood_slug  = ( is_array( $pl_hood_terms ) && ! empty( $pl_hood_terms ) ) ? (string) $pl_hood_terms[0] : '';
										?>
										<?php if ( $pl_is_online ) : ?>
											<div class="kq-field-full kq-online-fields-box" style="margin:0.15rem 0;">
												<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.55rem;">
													<strong style="font-size:0.9rem;">آدرس حضوری / محل تحویل حضوری (اختیاری)</strong>
													<span class="kq-muted" style="font-size:0.8rem;">در صورت نداشتن آدرس حضوری، این بخش را خالی بگذارید.</span>
												</div>
												<div class="kq-form-grid">
													<input type="text" name="address" class="kq-input kq-field-full" value="<?php echo esc_attr( $pl_addr_val ); ?>" placeholder="اختیاری — نشانی دفتر فروش، کارگاه یا محل تحویل حضوری در قم" />
													<select name="neighborhood" class="kq-select kq-field-full">
														<option value="">— محله آدرس حضوری در قم (اختیاری) —</option>
														<?php if ( is_array( $hoods ) ) : ?>
															<?php foreach ( $hoods as $hd ) : ?>
																<option value="<?php echo esc_attr( $hd->slug ); ?>" <?php selected( $pl_hood_slug, $hd->slug ); ?>><?php echo esc_html( $hd->name ); ?></option>
															<?php endforeach; ?>
														<?php endif; ?>
													</select>
													<label class="kq-check-inline kq-field-full">
														<input type="checkbox" name="has_physical_address" value="1" data-kq-portal-map-toggle <?php checked( $pl_has_map ); ?> />
														<span>نمایش موقعیت آدرس حضوری روی نقشه قم و دکمه‌های مسیریابی (اختیاری)</span>
													</label>
													<div class="kq-field-full" data-kq-portal-map-wrap <?php echo $pl_has_map ? '' : 'hidden'; ?>>
														<div class="kq-map-canvas" style="height:220px;" data-kq-pin-picker data-lat-input="kq-portal-lat-<?php echo esc_attr( (string) $pl->ID ); ?>" data-lng-input="kq-portal-lng-<?php echo esc_attr( (string) $pl->ID ); ?>"></div>
														<div style="display:flex;gap:0.5rem;margin-top:0.45rem;">
															<input id="kq-portal-lat-<?php echo esc_attr( (string) $pl->ID ); ?>" name="lat" type="text" dir="ltr" class="kq-input" value="<?php echo esc_attr( $pl_lat ); ?>" readonly />
															<input id="kq-portal-lng-<?php echo esc_attr( (string) $pl->ID ); ?>" name="lng" type="text" dir="ltr" class="kq-input" value="<?php echo esc_attr( $pl_lng ); ?>" readonly />
														</div>
													</div>
												</div>
											</div>
										<?php else : ?>
											<input type="text" name="address" class="kq-input kq-field-full" value="<?php echo esc_attr( $pl_addr_val ); ?>" placeholder="نشانی دقیق" />
										<?php endif; ?>
										<textarea name="excerpt" rows="2" class="kq-input kq-field-full" placeholder="<?php echo esc_attr( $pl_is_online ? 'معرفی کوتاه محصولات و خدمات آنلاین' : 'معرفی کوتاه مکان' ); ?>"><?php echo esc_textarea( wp_strip_all_tags( get_the_excerpt( $pl ) ) ); ?></textarea>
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
											<summary style="cursor:pointer;font-weight:700;font-size:0.9rem;"><?php echo esc_html( $pl_is_online ? 'ویرایش ساعات پاسخگویی و ثبت سفارش هفته ▾' : 'ویرایش ساعات کاری هفته ▾' ); ?></summary>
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
											<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( $pl_is_online ? 'ذخیره تغییرات کسب‌وکار آنلاین' : 'ذخیره تغییرات مکان' ); ?></button>
											<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
										</div>
									</form>
									<?php
									$pl_gallery_raw = (string) get_post_meta( $pl->ID, '_kojaqom_gallery_ids', true );
									$pl_gallery_ids = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $pl_gallery_raw ) ) ) ) );
									$pl_thumb_url   = get_the_post_thumbnail_url( $pl->ID, 'thumbnail' );
									?>
									<div style="margin-top:0.85rem;padding-top:0.85rem;border-top:1px dashed var(--kq-border);">
										<?php if ( $pl_thumb_url ) : ?>
											<div data-kq-featured-wrap="<?php echo esc_attr( (string) $pl->ID ); ?>" style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.75rem;padding:0.55rem 0.7rem;border:1px solid var(--kq-border);border-radius:10px;background:#f8fafc;">
												<div style="display:flex;align-items:center;gap:0.65rem;">
													<img src="<?php echo esc_url( $pl_thumb_url ); ?>" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:8px;" loading="lazy" />
													<div>
														<strong style="display:block;font-size:0.86rem;"><?php echo esc_html( $pl_is_online ? 'لوگو / تصویر شاخص فعلی' : 'تصویر شاخص فعلی مکان' ); ?></strong>
														<small class="kq-muted">برای تغییر، تصویر جدیدی بارگذاری کنید یا تصویر فعلی را حذف نمایید.</small>
													</div>
												</div>
												<button type="button" class="kq-btn kq-btn-outline" style="padding:0.3rem 0.65rem;font-size:0.8rem;color:#b91c1c;border-color:#fecaca;" data-kq-delete-featured-media="<?php echo esc_attr( (string) $pl->ID ); ?>">حذف تصویر شاخص</button>
											</div>
										<?php endif; ?>
										<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
											<strong style="font-size:0.9rem;"><?php echo esc_html( $pl_is_online ? 'گالری تصاویر محصولات و نمونه کارها' : 'گالری تصاویر مکان' ); ?></strong>
											<span class="kq-muted" style="font-size:0.82rem;"><?php echo esc_html( $fa_num( count( $pl_gallery_ids ) ) . ' از ' . $fa_num( $pl_max_gallery ) . ' تصویر' ); ?></span>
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
											<select name="target" class="kq-select" style="max-width:210px;">
												<option value="featured"><?php echo esc_html( $pl_is_online ? 'لوگو / تصویر شاخص' : 'تصویر شاخص مکان' ); ?></option>
												<?php if ( $pl_max_gallery > 0 ) : ?>
													<option value="gallery"><?php echo esc_html( 'افزودن به گالری (سقف ' . $fa_num( $pl_max_gallery ) . ')' ); ?></option>
												<?php else : ?>
													<option value="gallery" disabled>گالری در پلن فعلی غیرفعال است</option>
												<?php endif; ?>
											</select>
											<input type="file" name="image" accept="image/jpeg,image/png,image/webp" class="kq-input" style="max-width:240px;" required />
											<button type="submit" class="kq-btn kq-btn-outline">بارگذاری تصویر</button>
											<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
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

				<?php if ( ! $is_online_only ) :
					$max_branches_quota = max( 0, (int) ( $owner_ent['max_branches'] ?? 0 ) );
					$branches_count     = count( (array) $branches );
					?>
					<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-top:1.5rem;">
						<h4 style="margin:0;"><?php echo esc_html( (string) $pf['portal_add_branch_heading'] ); ?></h4>
						<span class="kq-badge"><?php echo esc_html( $fa_num( $branches_count ) . ' از ' . $fa_num( $max_branches_quota ) . ' شعبه' ); ?></span>
					</div>
					<?php if ( $max_branches_quota <= 0 || $branches_count >= $max_branches_quota ) : ?>
						<div class="kq-online-fields-box" style="margin-top:0.65rem;">
							<p class="kq-muted" style="margin:0 0 0.5rem;font-size:0.88rem;">
								<?php
								echo esc_html(
									$max_branches_quota <= 0
										? 'امکان ثبت شعبه اضافی در پلن فعلی شما فعال نیست.'
										: 'سقف مجاز ثبت شعبه در پلن فعلی شما تکمیل شده است.'
								);
								?>
							</p>
							<a class="kq-btn kq-btn-outline" href="#kq-upgrade-box">ارتقای پلن برای افزایش سقف شعب</a>
						</div>
					<?php else : ?>
						<form class="kq-form-grid" style="margin-top:0.65rem;" data-kq-portal-branch>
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
							<?php if ( ! empty( $physical_only ) ) : ?>
								<select name="place_id" class="kq-select">
									<option value="0">— اتصال به مکان حضوری اصلی (اختیاری) —</option>
									<?php foreach ( $physical_only as $pl ) : ?>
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
							<div class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></div>
						</form>
					<?php endif; ?>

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
												<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
											</div>
										</form>
									</div>
								</details>
							<?php endforeach; ?>
						</div>
					<?php endif; ?>
				<?php else : ?>
					<div class="kq-online-fields-box" style="margin-top:1.25rem;">
						<strong>مدیریت کانال‌های آنلاین</strong>
						<p class="kq-muted" style="margin:0.35rem 0 0;font-size:0.88rem;">بخش مدیریت شعب فیزیکی برای حساب‌های صرفاً آنلاین غیرفعال است. در صورت راه‌اندازی فروشگاه یا شعبه حضوری در قم، از طریق ثبت تیکت پشتیبانی اطلاع دهید.</p>
					</div>
				<?php endif; ?>
			</div>

			<div class="kq-card kq-portal-section" id="kq-portal-ticket-box">
				<h3><?php echo esc_html( (string) $pf['portal_ticket_heading'] ); ?></h3>
				<form class="kq-form-grid" data-kq-portal-ticket>
					<input type="text" name="subject" class="kq-input kq-field-full" required placeholder="<?php echo esc_attr( $is_online_only ? 'موضوع تیکت (مثال: درخواست اتصال مقاله وبلاگ یا تغییر نام فروشگاه)' : 'موضوع تیکت (مثال: درخواست اتصال مقالات وبلاگ یا بروزرسانی ساعات کاری)' ); ?>" />
					<select name="category" class="kq-select" data-kq-ticket-category>
						<option value="content_edit">درخواست ویرایش محتوا / تصاویر</option>
						<option value="blog_link_request">درخواست اتصال مطالب وبلاگ به صفحه کسب‌وکار</option>
						<option value="billing">مالی و ارتقای پکیج VIP</option>
						<option value="event_request">ثبت رویداد یا جشنواره</option>
						<option value="technical">پشتیبانی فنی</option>
					</select>
					<select name="priority" class="kq-select">
						<option value="normal">اولویت عادی</option>
						<?php if ( ! empty( $owner_ent['can_urgent_ticket'] ) ) : ?>
							<option value="urgent">فوری</option>
						<?php else : ?>
							<option value="urgent" disabled>فوری (ویژه پلن‌های ارتقایافته)</option>
						<?php endif; ?>
					</select>
					<?php if ( ! empty( $all_places ) ) : ?>
						<select name="place_id" class="kq-select kq-field-full">
							<option value="0"><?php echo esc_html( $is_online_only ? '— مربوط به کدام کسب‌وکار آنلاین؟ (اختیاری) —' : '— مربوط به کدام مکان؟ (اختیاری) —' ); ?></option>
							<?php foreach ( $all_places as $pl ) : ?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>"><?php echo esc_html( get_the_title( $pl ) ); ?></option>
							<?php endforeach; ?>
						</select>
					<?php endif; ?>
					<div class="kq-field-full kq-online-fields-box" data-kq-ticket-blog-urls-wrap hidden>
						<label style="display:block;font-weight:700;margin-bottom:0.35rem;font-size:0.88rem;">پیوند (لینک) صفحات وبلاگ یا مجله جهت اتصال به صفحه کسب‌وکار (هر لینک در یک خط):</label>
						<textarea name="blog_urls" rows="3" dir="ltr" class="kq-input" placeholder="https://kojaqom.ir/blog/sample-article-1/&#10;https://kojaqom.ir/blog/sample-article-2/"></textarea>
						<small class="kq-muted">پس از بررسی و تایید ادمین، این مطالب به‌صورت مستقیم در بخش «مطالب مرتبط وبلاگ» صفحه کسب‌وکار شما نمایش داده می‌شوند.</small>
					</div>
					<textarea name="body" rows="3" class="kq-input kq-field-full" required placeholder="شرح دقیق درخواست خود را بنویسید..."></textarea>
					<button type="submit" class="kq-btn kq-btn-primary">ارسال تیکت</button>
					<div class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></div>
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
											<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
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

		<?php if ( ! empty( $all_places ) ) : ?>
			<div id="kq-portal-offers" class="kq-card kq-portal-section" style="margin-top:1.5rem;">
				<div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.75rem;">
					<div>
						<h3 style="margin:0 0 0.2rem;">مدیریت تخفیف‌ها و کدهای تخفیف زمان‌دار</h3>
						<p class="kq-muted" style="margin:0;font-size:0.86rem;">تخفیف‌های فعال شما در صفحه «پیشنهاد ویژه»، روی کارت کسب‌وکار و در صفحه اختصاصی شما نمایش داده می‌شوند و پس از تاریخ انقضا به صورت خودکار غیرفعال می‌گردند.</p>
					</div>
					<span class="kq-badge kq-badge-rose"><?php echo esc_html( $fa_num( $active_offers_count ) . ' فعال (سقف پلن: ' . $fa_num( $max_offers_any ) . ')' ); ?></span>
				</div>

				<?php if ( $max_offers_any > 0 ) : ?>
					<form class="kq-form-grid" data-kq-portal-offer>
						<select name="place_id" class="kq-select" required>
							<?php foreach ( $all_places as $pl ) :
								$pl_o_ent = function_exists( 'kojaqom_get_place_plan_entitlements' ) ? kojaqom_get_place_plan_entitlements( (int) $pl->ID ) : $owner_ent;
								$pl_o_max = max( 0, (int) ( $pl_o_ent['max_offers'] ?? 0 ) );
								?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>" <?php disabled( $pl_o_max <= 0 ); ?>>
									<?php echo esc_html( get_the_title( $pl ) . ' (سقف ' . $fa_num( $pl_o_max ) . ' تخفیف فعال)' ); ?>
								</option>
							<?php endforeach; ?>
						</select>
						<input type="text" name="title" class="kq-input" required placeholder="عنوان تخفیف (مثلاً: ۲۰٪ تخفیف سفارش اول)" />
						<input type="text" name="discount_label" class="kq-input" required placeholder="برچسب تخفیف (مثلاً: ۲۰٪ تخفیف یا ۱۰۰ هزار تومان)" />
						<input type="text" name="coupon_code" dir="ltr" class="kq-input" placeholder="کد تخفیف (اختیاری — مثلاً: QOM20)" />
						<select name="offer_scope" class="kq-select">
							<?php if ( ! $is_online_only ) : ?>
								<option value="in_person">قابل استفاده حضوری</option>
							<?php endif; ?>
							<option value="online" <?php selected( $is_online_only ); ?>>قابل استفاده آنلاین / غیرحضوری</option>
							<option value="both">حضوری و آنلاین</option>
						</select>
						<div>
							<input type="date" name="expires_at" class="kq-input" required min="<?php echo esc_attr( current_time( 'Y-m-d' ) ); ?>" value="<?php echo esc_attr( wp_date( 'Y-m-d', current_time( 'timestamp' ) + 14 * DAY_IN_SECONDS ) ); ?>" aria-label="تاریخ انقضای تخفیف" />
						</div>
						<textarea name="description" rows="2" class="kq-input kq-field-full" placeholder="شرایط استفاده از تخفیف یا کد تخفیف (اختیاری)"></textarea>
						<div class="kq-field-full" style="display:flex;gap:0.75rem;align-items:center;flex-wrap:wrap;">
							<button type="submit" class="kq-btn kq-btn-primary">انتشار تخفیف زمان‌دار</button>
							<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
						</div>
					</form>
				<?php else : ?>
					<div class="kq-online-fields-box">
						<p class="kq-muted" style="margin:0 0 0.65rem;">سهمیه ثبت تخفیف و کد تخفیف زمان‌دار در پلن فعلی شما صفر است. با ارتقا به پلن برگزیده یا VIP می‌توانید تخفیف‌های ویژه خود را در صفحه پیشنهاد ویژه قم منتشر کنید.</p>
						<a class="kq-btn kq-btn-amber" href="#kq-upgrade-box">ارتقای پلن و فعال‌سازی بخش تخفیف‌ها</a>
					</div>
				<?php endif; ?>

				<?php if ( ! empty( $owner_offers ) ) : ?>
					<div class="kq-ticket-list" style="margin-top:1rem;">
						<?php
						$now_off_ts = current_time( 'timestamp' );
						foreach ( $owner_offers as $off ) :
							$off_exp_fa   = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $off->expires_at ) : substr( (string) $off->expires_at, 0, 10 );
							$off_exp_date = substr( (string) $off->expires_at, 0, 10 );
							$off_exp_ts   = strtotime( (string) $off->expires_at );
							$off_soon     = ( 'active' === (string) $off->status && $off_exp_ts && $off_exp_ts >= $now_off_ts && ( $off_exp_ts - $now_off_ts ) <= 2 * DAY_IN_SECONDS );
							$off_clicks   = isset( $off->usage_clicks ) ? (int) $off->usage_clicks : 0;
							?>
							<details class="kq-ticket-thread" data-kq-offer-item="<?php echo esc_attr( (string) $off->id ); ?>">
								<summary style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;">
									<div>
										<div style="display:flex;gap:0.4rem;align-items:center;flex-wrap:wrap;margin-bottom:0.35rem;">
											<span class="kq-badge kq-badge-rose"><?php echo esc_html( (string) $off->discount_label ); ?></span>
											<span class="kq-badge"><?php echo esc_html( kojaqom_label( 'offer_scope', (string) $off->offer_scope ) ); ?></span>
											<span class="kq-badge <?php echo 'active' === (string) $off->status ? 'kq-badge-teal' : ''; ?>"><?php echo esc_html( kojaqom_label( 'offer_status', (string) $off->status ) ); ?></span>
											<?php if ( $off_soon ) : ?>
												<span class="kq-badge kq-badge-amber">⏳ رو به اتمام</span>
											<?php endif; ?>
											<?php if ( '' !== (string) $off->coupon_code ) : ?>
												<code class="kq-coupon-code" dir="ltr"><?php echo esc_html( (string) $off->coupon_code ); ?></code>
											<?php endif; ?>
										</div>
										<strong><?php echo esc_html( (string) $off->title ); ?></strong>
										<div class="kq-muted" style="font-size:0.84rem;margin-top:0.2rem;">
											<?php echo esc_html( get_the_title( (int) $off->place_id ) ); ?> • انقضا: <?php echo esc_html( $off_exp_fa ); ?> • کپی/استفاده: <?php echo esc_html( $fa_num( $off_clicks ) ); ?> بار
										</div>
									</div>
									<span class="kq-btn kq-btn-outline" style="padding:0.28rem 0.65rem;font-size:0.8rem;">ویرایش / حذف</span>
								</summary>
								<div class="kq-ticket-body">
									<form class="kq-form-grid" data-kq-edit-offer-form="<?php echo esc_attr( (string) $off->id ); ?>">
										<input type="text" name="title" class="kq-input" required value="<?php echo esc_attr( (string) $off->title ); ?>" placeholder="عنوان تخفیف" />
										<input type="text" name="discount_label" class="kq-input" required value="<?php echo esc_attr( (string) $off->discount_label ); ?>" placeholder="برچسب تخفیف" />
										<input type="text" name="coupon_code" dir="ltr" class="kq-input" value="<?php echo esc_attr( (string) $off->coupon_code ); ?>" placeholder="کد تخفیف (اختیاری)" />
										<select name="offer_scope" class="kq-select">
											<?php if ( ! $is_online_only ) : ?>
												<option value="in_person" <?php selected( (string) $off->offer_scope, 'in_person' ); ?>>قابل استفاده حضوری</option>
											<?php endif; ?>
											<option value="online" <?php selected( (string) $off->offer_scope, 'online' ); ?>>قابل استفاده آنلاین / غیرحضوری</option>
											<option value="both" <?php selected( (string) $off->offer_scope, 'both' ); ?>>حضوری و آنلاین</option>
										</select>
										<input type="date" name="expires_at" class="kq-input" required min="<?php echo esc_attr( current_time( 'Y-m-d' ) ); ?>" value="<?php echo esc_attr( $off_exp_date ); ?>" aria-label="تاریخ انقضا" />
										<textarea name="description" rows="2" class="kq-input kq-field-full" placeholder="شرایط استفاده (اختیاری)"><?php echo esc_textarea( (string) $off->description ); ?></textarea>
										<div class="kq-field-full" style="display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap;">
											<button type="submit" class="kq-btn kq-btn-primary">ذخیره تغییرات تخفیف</button>
											<button type="button" class="kq-btn kq-btn-outline" data-kq-delete-offer="<?php echo esc_attr( (string) $off->id ); ?>" style="color:#b91c1c;border-color:#fecaca;">حذف تخفیف</button>
											<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
										</div>
									</form>
								</div>
							</details>
						<?php endforeach; ?>
					</div>
				<?php endif; ?>
			</div>
		<?php endif; ?>

		<div id="kq-portal-reviews" class="kq-card kq-portal-section" style="margin-top:1.5rem;">
			<h3><?php echo esc_html( (string) $pf['portal_reviews_heading'] ); ?></h3>
			<?php if ( empty( $reviews ) ) : ?>
				<p class="kq-muted">دیدگاه تاییدشده‌ای برای مکان‌های شما ثبت نشده است.</p>
			<?php else : ?>
				<div class="kq-reviews-list">
					<?php foreach ( $reviews as $rev ) :
						$existing_reply = (string) get_comment_meta( (int) $rev->comment_ID, '_kojaqom_owner_reply', true );
						$rev_ent        = function_exists( 'kojaqom_get_place_plan_entitlements' )
							? kojaqom_get_place_plan_entitlements( (int) $rev->comment_post_ID )
							: $owner_ent;
						?>
						<div class="kq-review-card">
							<div class="kq-review-head">
								<strong><?php echo esc_html( $rev->comment_author ); ?></strong>
								<span><?php echo esc_html( get_the_title( (int) $rev->comment_post_ID ) ); ?></span>
							</div>
							<p><?php echo esc_html( $rev->comment_content ); ?></p>
							<?php if ( ! empty( $rev_ent['can_reply_reviews'] ) ) : ?>
								<form class="kq-inline-reply" data-kq-reply-review="<?php echo esc_attr( (string) $rev->comment_ID ); ?>">
									<input type="text" name="reply" class="kq-input" value="<?php echo esc_attr( $existing_reply ); ?>" placeholder="پاسخ رسمی مالک کسب‌وکار..." required />
									<button type="submit" class="kq-btn kq-btn-primary">ذخیره پاسخ</button>
									<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
								</form>
							<?php else : ?>
								<p class="kq-muted" style="margin:0.45rem 0 0;font-size:0.84rem;">پاسخ رسمی به دیدگاه مشتریان در پلن فعلی این کسب‌وکار غیرفعال است. <a href="#kq-upgrade-box" style="color:var(--kq-primary);font-weight:700;">ارتقای پلن ←</a></p>
							<?php endif; ?>
						</div>
					<?php endforeach; ?>
				</div>
			<?php endif; ?>
		</div>

		<?php if ( ! empty( $campaigns ) ) : ?>
			<div id="kq-portal-campaigns" class="kq-card kq-portal-section" style="margin-top:1.5rem;">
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
			<div id="kq-portal-payments" class="kq-card kq-portal-section" style="margin-top:1.5rem;">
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

			<div id="kq-receipt-modal" class="kq-modal" role="dialog" aria-modal="true" aria-labelledby="kq-receipt-title" hidden>
				<div class="kq-card kq-receipt-sheet" style="max-width:540px;width:92%;">
					<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid var(--kq-primary);padding-bottom:0.75rem;margin-bottom:1rem;">
						<div>
							<strong id="kq-receipt-title" style="font-size:1.15rem;color:var(--kq-primary);"><?php echo esc_html( (string) ( $settings['site_title'] ?? 'کجاقم' ) ); ?></strong>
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
 * [kojaqom_offers] - Active timed discounts & coupons (Physical + Online) + VIP promoted places.
 */
function kojaqom_shortcode_offers(): string {
	global $wpdb;
	$t            = kojaqom_get_tables();
	$p            = kojaqom_get_pages_content()['interactive_pages'];
	$paged        = max( 1, absint( $_GET['offers_page'] ?? 1 ) );
	$scope_filter = isset( $_GET['offer_scope'] ) ? sanitize_key( wp_unslash( $_GET['offer_scope'] ) ) : '';
	if ( ! in_array( $scope_filter, array( 'in_person', 'online' ), true ) ) {
		$scope_filter = '';
	}
	$offers_url = kojaqom_get_page_url( 'offers', 'special-offers' );
	$now_mysql  = current_time( 'mysql' );
	$now_ts     = current_time( 'timestamp' );

	$where_scope = '';
	if ( 'in_person' === $scope_filter ) {
		$where_scope = "AND o.offer_scope IN ('in_person','both')";
	} elseif ( 'online' === $scope_filter ) {
		$where_scope = "AND o.offer_scope IN ('online','both')";
	}

	$active_offers = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT o.*, p.post_title AS place_title
			 FROM {$t['offers']} o
			 INNER JOIN {$wpdb->posts} p ON p.ID = o.place_id AND p.post_status = 'publish' AND p.post_type = 'kojaqom_place'
			 WHERE o.status = 'active' AND o.expires_at >= %s {$where_scope}
			 ORDER BY o.expires_at ASC, o.id DESC
			 LIMIT 24",
			$now_mysql
		)
	);
	$blocked_offer_pids = function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ? kojaqom_get_hidden_or_blocked_place_ids() : array();
	if ( ! empty( $blocked_offer_pids ) && ! empty( $active_offers ) ) {
		$active_offers = array_values(
			array_filter(
				$active_offers,
				static function ( $off_row ) use ( $blocked_offer_pids ): bool {
					return ! in_array( (int) $off_row->place_id, $blocked_offer_pids, true );
				}
			)
		);
	}

	$vip_args = array(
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
	);
	if ( ! empty( $blocked_offer_pids ) ) {
		$vip_args['post__not_in'] = $blocked_offer_pids;
	}
	$q = new WP_Query( $vip_args );

	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.25rem;">
		<h1 style="margin:0 0 0.35rem;font-size:1.55rem;"><?php echo esc_html( (string) $p['offers_heading'] ); ?></h1>
		<p class="kq-muted" style="margin:0 0 1rem;"><?php echo esc_html( (string) $p['offers_subtitle'] ); ?></p>
		<div class="kq-dir-switch" style="margin-bottom:0;">
			<a class="kq-dir-tab <?php echo '' === $scope_filter ? 'is-active' : ''; ?>" href="<?php echo esc_url( $offers_url ); ?>">همه تخفیف‌های قم</a>
			<a class="kq-dir-tab <?php echo 'in_person' === $scope_filter ? 'is-active' : ''; ?>" href="<?php echo esc_url( add_query_arg( 'offer_scope', 'in_person', $offers_url ) ); ?>">تخفیف‌های حضوری</a>
			<a class="kq-dir-tab <?php echo 'online' === $scope_filter ? 'is-active' : ''; ?>" href="<?php echo esc_url( add_query_arg( 'offer_scope', 'online', $offers_url ) ); ?>">تخفیف‌های آنلاین قم</a>
		</div>
	</div>

	<section style="margin-bottom:2rem;">
		<div class="kq-section-head">
			<div>
				<h2 style="margin:0 0 0.25rem;">تخفیف‌ها و کدهای تخفیف فعال زمان‌دار</h2>
				<p class="kq-muted" style="margin:0;">پیشنهادهای واقعی و دارای تاریخ انقضا از کسب‌وکارهای حضوری و آنلاین قم</p>
			</div>
		</div>
		<?php if ( ! empty( $active_offers ) ) : ?>
			<div class="kq-grid-3">
				<?php foreach ( $active_offers as $off ) :
					$off_pid   = (int) $off->place_id;
					$exp_ts    = strtotime( (string) $off->expires_at );
					$rem_days  = $exp_ts ? max( 0, (int) ceil( ( $exp_ts - $now_ts ) / DAY_IN_SECONDS ) ) : 0;
					$is_soon   = $exp_ts && ( $exp_ts - $now_ts ) <= 2 * DAY_IN_SECONDS;
					$exp_fa    = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $off->expires_at ) : substr( (string) $off->expires_at, 0, 10 );
					$rem_label = $rem_days <= 1 ? 'روز پایانی' : ( ( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $rem_days ) : (string) $rem_days ) . ' روز مانده' );
					?>
					<article class="kq-card kq-offer-card">
						<div class="kq-offer-head">
							<span class="kq-badge kq-badge-rose">🏷 <?php echo esc_html( (string) $off->discount_label ); ?></span>
							<span class="kq-badge <?php echo 'online' === (string) $off->offer_scope ? 'kq-badge-indigo' : 'kq-badge-teal'; ?>"><?php echo esc_html( kojaqom_label( 'offer_scope', (string) $off->offer_scope ) ); ?></span>
							<?php if ( $is_soon ) : ?>
								<span class="kq-badge kq-badge-amber">⏳ رو به اتمام</span>
							<?php else : ?>
								<span class="kq-badge"><?php echo esc_html( $rem_label ); ?></span>
							<?php endif; ?>
						</div>
						<h3 style="margin:0.65rem 0 0.3rem;font-size:1.05rem;"><?php echo esc_html( (string) $off->title ); ?></h3>
						<div class="kq-offer-place">
							<a href="<?php echo esc_url( get_permalink( $off_pid ) ); ?>" style="font-weight:700;color:var(--kq-primary);"><?php echo esc_html( (string) $off->place_title ); ?></a>
							<?php
							if ( function_exists( 'kojaqom_render_place_ticks_html' ) ) {
								echo kojaqom_render_place_ticks_html( $off_pid, 'sm' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
							}
							?>
						</div>
						<?php if ( '' !== trim( (string) $off->description ) ) : ?>
							<p class="kq-muted" style="margin:0.45rem 0 0.75rem;font-size:0.86rem;"><?php echo esc_html( wp_trim_words( (string) $off->description, 22 ) ); ?></p>
						<?php endif; ?>
						<?php if ( '' !== trim( (string) $off->coupon_code ) ) : ?>
							<div class="kq-coupon-box">
								<code class="kq-coupon-code" dir="ltr"><?php echo esc_html( (string) $off->coupon_code ); ?></code>
								<button type="button" class="kq-btn kq-btn-primary" style="padding:0.38rem 0.8rem;font-size:0.8rem;" data-kq-copy-coupon="<?php echo esc_attr( (string) $off->coupon_code ); ?>" data-offer-id="<?php echo esc_attr( (string) $off->id ); ?>">کپی کد</button>
							</div>
						<?php endif; ?>
						<div class="kq-offer-foot">
							<span class="kq-muted" style="font-size:0.8rem;">اعتبار تا <?php echo esc_html( $exp_fa ); ?></span>
							<a class="kq-link" style="font-size:0.84rem;" href="<?php echo esc_url( get_permalink( $off_pid ) ); ?>">مشاهده کسب‌وکار ←</a>
						</div>
					</article>
				<?php endforeach; ?>
			</div>
		<?php else : ?>
			<div class="kq-card">
				<p class="kq-muted" style="margin:0;">در حال حاضر تخفیف زمان‌دار فعالی در این فیلتر ثبت نشده است.</p>
			</div>
		<?php endif; ?>
	</section>

	<section>
		<div class="kq-section-head">
			<div>
				<h2 style="margin:0 0 0.25rem;">کسب‌وکارهای ویژه و جایگاه‌های VIP قم</h2>
				<p class="kq-muted" style="margin:0;">مجموعه‌های برگزیده با پکیج ویژه کجاقم</p>
			</div>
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
				<?php for ( $i = 1; $i <= (int) $q->max_num_pages; $i++ ) :
					$pg_args = array( 'offers_page' => $i );
					if ( '' !== $scope_filter ) {
						$pg_args['offer_scope'] = $scope_filter;
					}
					?>
					<a class="kq-btn <?php echo $i === $paged ? 'kq-btn-primary' : 'kq-btn-outline'; ?>" href="<?php echo esc_url( add_query_arg( $pg_args, $offers_url ) ); ?>"><?php echo esc_html( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $i ) : (string) $i ); ?></a>
				<?php endfor; ?>
			</div>
		<?php endif; ?>
	</section>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_advertising] - Separate Advertising packages for Physical vs Online Qom businesses with live entitlements.
 */
function kojaqom_shortcode_advertising(): string {
	$settings          = kojaqom_get_site_settings();
	$ad                = kojaqom_get_pages_content()['advertising'];
	$matrix            = function_exists( 'kojaqom_get_plan_entitlements' ) ? kojaqom_get_plan_entitlements() : array();
	$submit_url        = kojaqom_get_page_url( 'submit_place', 'submit-place' );
	$online_submit_url = add_query_arg( 'type', 'online_business', $submit_url );
	$portal_url        = kojaqom_get_page_url( 'business_portal', 'business-portal' );

	$format_price = static function ( int $amount, string $tier_key ) use ( $matrix ): string {
		$days     = max( 1, (int) ( $matrix[ $tier_key ]['duration_days'] ?? 30 ) );
		$days_lbl = 30 === $days
			? '۳۰ روز'
			: ( ( function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $days ) : (string) $days ) . ' روز' );
		return number_format_i18n( $amount ) . ' تومان / ' . $days_lbl;
	};

	$build_quotas = static function ( string $tier_key, bool $is_online_tier ) use ( $matrix ): array {
		$cfg = $matrix[ $tier_key ] ?? array();
		if ( empty( $cfg ) ) {
			return array();
		}
		$fa = static function ( int $n ): string {
			return function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $n ) : (string) $n;
		};
		$out = array();
		if ( ! empty( $cfg['has_gold_tick'] ) ) {
			$out[] = array( 'type' => 'gold', 'text' => '★ شامل تیک طلایی ویژه روی کارت و صفحه کسب‌وکار' );
		}
		if ( ! empty( $cfg['has_blue_tick_included'] ) ) {
			$out[] = array( 'type' => 'blue', 'text' => '✓ شامل تیک آبی تاییدشده (Verified)' );
		}
		$gal = max( 0, (int) ( $cfg['max_gallery'] ?? 0 ) );
		$out[] = array( 'type' => 'std', 'text' => $gal > 0 ? ( 'گالری تصاویر: تا ' . $fa( $gal ) . ' تصویر' ) : 'بدون گالری اضافه (فقط تصویر شاخص)' );
		$off = max( 0, (int) ( $cfg['max_offers'] ?? 0 ) );
		$out[] = array( 'type' => 'std', 'text' => $off > 0 ? ( 'ثبت تخفیف و کد تخفیف زمان‌دار: تا ' . $fa( $off ) . ' تخفیف فعال' ) : 'بدون سهمیه ثبت تخفیف زمان‌دار' );
		if ( ! $is_online_tier ) {
			$br    = max( 0, (int) ( $cfg['max_branches'] ?? 0 ) );
			$out[] = array( 'type' => 'std', 'text' => $br > 0 ? ( 'مدیریت شعب: تا ' . $fa( $br ) . ' شعبه' ) : 'بدون قابلیت ثبت شعبه اضافی' );
		}
		if ( ! empty( $cfg['can_reply_reviews'] ) ) {
			$out[] = array( 'type' => 'std', 'text' => 'پاسخ رسمی مالک به دیدگاه‌های مشتریان' );
		}
		if ( ! empty( $cfg['can_urgent_ticket'] ) ) {
			$out[] = array( 'type' => 'std', 'text' => 'ارسال تیکت با اولویت فوری به پشتیبانی' );
		}
		return $out;
	};

	$feat_price    = $format_price( (int) ( $settings['featured_plan_price'] ?? 950000 ), 'physical_featured' );
	$vip_price     = $format_price( (int) ( $settings['vip_plan_price'] ?? 2400000 ), 'physical_vip' );
	$on_feat_price = $format_price( (int) ( $settings['online_featured_plan_price'] ?? 650000 ), 'online_featured' );
	$on_vip_price  = $format_price( (int) ( $settings['online_vip_plan_price'] ?? 1650000 ), 'online_vip' );
	$active_owner  = is_user_logged_in() ? kojaqom_get_owner_by_wp_user( get_current_user_id() ) : null;
	$can_checkout  = $active_owner && kojaqom_is_owner_portal_active( $active_owner );
	$active_tab    = isset( $_GET['tab'] ) && 'online' === sanitize_key( wp_unslash( $_GET['tab'] ) ) ? 'online' : 'physical';

	$physical_plans = array(
		array(
			'tier_key'  => 'physical_free',
			'highlight' => false,
			'badge_cls' => '',
			'btn_cls'   => 'kq-btn-outline',
			'badge'     => (string) $ad['plan1_badge'],
			'title'     => (string) $ad['plan1_title'],
			'price'     => (string) $ad['plan1_price'],
			'desc'      => (string) $ad['plan1_desc'],
			'features'  => kojaqom_parse_lines( (string) $ad['plan1_features'] ),
			'quotas'    => $build_quotas( 'physical_free', false ),
			'btn'       => (string) $ad['plan1_btn'],
			'url'       => $submit_url,
		),
		array(
			'tier_key'  => 'physical_featured',
			'highlight' => true,
			'badge_cls' => 'kq-badge-amber',
			'btn_cls'   => 'kq-btn-primary',
			'badge'     => (string) $ad['plan2_badge'],
			'title'     => (string) $ad['plan2_title'],
			'price'     => '' !== trim( (string) $ad['plan2_price'] ) ? (string) $ad['plan2_price'] : $feat_price,
			'desc'      => (string) $ad['plan2_desc'],
			'features'  => kojaqom_parse_lines( (string) $ad['plan2_features'] ),
			'quotas'    => $build_quotas( 'physical_featured', false ),
			'btn'       => (string) $ad['plan2_btn'],
			'url'       => $can_checkout ? ( $portal_url . '#kq-upgrade-box' ) : add_query_arg( 'plan', 'featured', $submit_url ),
		),
		array(
			'tier_key'  => 'physical_vip',
			'highlight' => false,
			'badge_cls' => 'kq-badge-teal',
			'btn_cls'   => 'kq-btn-primary',
			'badge'     => (string) $ad['plan3_badge'],
			'title'     => (string) $ad['plan3_title'],
			'price'     => '' !== trim( (string) $ad['plan3_price'] ) ? (string) $ad['plan3_price'] : $vip_price,
			'desc'      => (string) $ad['plan3_desc'],
			'features'  => kojaqom_parse_lines( (string) $ad['plan3_features'] ),
			'quotas'    => $build_quotas( 'physical_vip', false ),
			'btn'       => (string) $ad['plan3_btn'],
			'url'       => $can_checkout ? ( $portal_url . '#kq-upgrade-box' ) : add_query_arg( 'plan', 'vip', $submit_url ),
		),
	);

	$online_plans = array(
		array(
			'tier_key'  => 'online_free',
			'highlight' => false,
			'badge_cls' => 'kq-badge-indigo',
			'btn_cls'   => 'kq-btn-outline',
			'badge'     => (string) ( $ad['online_plan1_badge'] ?? 'رایگان آنلاین' ),
			'title'     => (string) ( $ad['online_plan1_title'] ?? 'ثبت پایه کسب‌وکار آنلاین' ),
			'price'     => (string) ( $ad['online_plan1_price'] ?? '۰ تومان' ),
			'desc'      => (string) ( $ad['online_plan1_desc'] ?? '' ),
			'features'  => kojaqom_parse_lines( (string) ( $ad['online_plan1_features'] ?? '' ) ),
			'quotas'    => $build_quotas( 'online_free', true ),
			'btn'       => (string) ( $ad['online_plan1_btn'] ?? 'ثبت رایگان کسب‌وکار آنلاین' ),
			'url'       => $online_submit_url,
		),
		array(
			'tier_key'  => 'online_featured',
			'highlight' => true,
			'badge_cls' => 'kq-badge-indigo',
			'btn_cls'   => 'kq-btn-primary',
			'badge'     => (string) ( $ad['online_plan2_badge'] ?? 'پیشنهاد رشد فروش' ),
			'title'     => (string) ( $ad['online_plan2_title'] ?? 'پکیج برگزیده آنلاین' ),
			'price'     => '' !== trim( (string) ( $ad['online_plan2_price'] ?? '' ) ) ? (string) $ad['online_plan2_price'] : $on_feat_price,
			'desc'      => (string) ( $ad['online_plan2_desc'] ?? '' ),
			'features'  => kojaqom_parse_lines( (string) ( $ad['online_plan2_features'] ?? '' ) ),
			'quotas'    => $build_quotas( 'online_featured', true ),
			'btn'       => (string) ( $ad['online_plan2_btn'] ?? 'فعال‌سازی پکیج برگزیده آنلاین' ),
			'url'       => $can_checkout ? ( $portal_url . '#kq-upgrade-box' ) : add_query_arg( 'plan', 'featured', $online_submit_url ),
		),
		array(
			'tier_key'  => 'online_vip',
			'highlight' => false,
			'badge_cls' => 'kq-badge-amber',
			'btn_cls'   => 'kq-btn-primary',
			'badge'     => (string) ( $ad['online_plan3_badge'] ?? 'حداکثر فروش آنلاین' ),
			'title'     => (string) ( $ad['online_plan3_title'] ?? 'پکیج VIP کسب‌وکارهای آنلاین' ),
			'price'     => '' !== trim( (string) ( $ad['online_plan3_price'] ?? '' ) ) ? (string) $ad['online_plan3_price'] : $on_vip_price,
			'desc'      => (string) ( $ad['online_plan3_desc'] ?? '' ),
			'features'  => kojaqom_parse_lines( (string) ( $ad['online_plan3_features'] ?? '' ) ),
			'quotas'    => $build_quotas( 'online_vip', true ),
			'btn'       => (string) ( $ad['online_plan3_btn'] ?? 'فعال‌سازی VIP آنلاین' ),
			'url'       => $can_checkout ? ( $portal_url . '#kq-upgrade-box' ) : add_query_arg( 'plan', 'vip', $online_submit_url ),
		),
	);

	$render_grid = static function ( array $plans ) use ( $matrix ): void {
		echo '<div class="kq-ad-plans">';
		foreach ( $plans as $pl ) {
			$tier_cfg = $matrix[ $pl['tier_key'] ] ?? array();
			?>
			<div class="kq-card kq-plan-card <?php echo $pl['highlight'] ? 'kq-plan-highlight' : ''; ?>">
				<div style="display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;">
					<span class="kq-badge <?php echo esc_attr( $pl['badge_cls'] ); ?>"><?php echo esc_html( $pl['badge'] ); ?></span>
					<?php if ( ! empty( $tier_cfg['has_gold_tick'] ) ) : ?>
						<span class="kq-badge kq-badge-gold">★ تیک طلایی</span>
					<?php endif; ?>
					<?php if ( ! empty( $tier_cfg['has_blue_tick_included'] ) ) : ?>
						<span class="kq-badge kq-badge-blue">✓ تیک آبی</span>
					<?php endif; ?>
				</div>
				<h3><?php echo esc_html( $pl['title'] ); ?></h3>
				<p class="kq-plan-price"><?php echo esc_html( $pl['price'] ); ?></p>
				<p class="kq-muted"><?php echo esc_html( $pl['desc'] ); ?></p>
				<?php if ( ! empty( $pl['quotas'] ) ) : ?>
					<ul class="kq-plan-quotas">
						<?php foreach ( $pl['quotas'] as $q_item ) : ?>
							<li class="is-<?php echo esc_attr( (string) $q_item['type'] ); ?>"><?php echo esc_html( (string) $q_item['text'] ); ?></li>
						<?php endforeach; ?>
					</ul>
				<?php endif; ?>
				<?php if ( ! empty( $pl['features'] ) ) : ?>
					<ul class="kq-simple-list" style="margin:0.65rem 0 1.25rem;">
						<?php foreach ( $pl['features'] as $feat ) : ?>
							<li>✓ <?php echo esc_html( $feat ); ?></li>
						<?php endforeach; ?>
					</ul>
				<?php endif; ?>
				<a class="kq-btn <?php echo esc_attr( $pl['btn_cls'] ); ?>" href="<?php echo esc_url( (string) $pl['url'] ); ?>"><?php echo esc_html( $pl['btn'] ); ?></a>
			</div>
			<?php
		}
		echo '</div>';
	};

	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.25rem;">
		<h1 style="margin:0 0 0.35rem;font-size:1.55rem;"><?php echo esc_html( (string) $ad['intro_title'] ); ?></h1>
		<p class="kq-muted" style="margin:0 0 1rem;"><?php echo esc_html( (string) $ad['intro_subtitle'] ); ?></p>
		<div class="kq-dir-switch" data-kq-plan-tabs role="tablist">
			<button type="button" class="kq-dir-tab <?php echo 'physical' === $active_tab ? 'is-active' : ''; ?>" data-kq-plan-tab="physical" role="tab" aria-selected="<?php echo 'physical' === $active_tab ? 'true' : 'false'; ?>">پکیج‌های کسب‌وکارهای حضوری قم</button>
			<button type="button" class="kq-dir-tab <?php echo 'online' === $active_tab ? 'is-active' : ''; ?>" data-kq-plan-tab="online" role="tab" aria-selected="<?php echo 'online' === $active_tab ? 'true' : 'false'; ?>">پکیج‌های کسب‌وکارهای آنلاین قم</button>
		</div>
	</div>

	<div data-kq-plan-panel="physical" <?php echo 'physical' === $active_tab ? '' : 'hidden'; ?>>
		<?php $render_grid( $physical_plans ); ?>
	</div>

	<div data-kq-plan-panel="online" <?php echo 'online' === $active_tab ? '' : 'hidden'; ?>>
		<div class="kq-card kq-online-fields-box" style="margin-bottom:1.25rem;">
			<h2 style="margin:0 0 0.25rem;font-size:1.25rem;"><?php echo esc_html( (string) ( $ad['online_intro_title'] ?? 'تعرفه ویژه کسب‌وکارها و فروشگاه‌های آنلاین قم' ) ); ?></h2>
			<p class="kq-muted" style="margin:0;"><?php echo esc_html( (string) ( $ad['online_intro_subtitle'] ?? '' ) ); ?></p>
		</div>
		<?php $render_grid( $online_plans ); ?>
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
	<section class="kq-bookmarks-app">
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
					<div class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></div>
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
		$acct_url = kojaqom_get_page_url( 'account', 'my-account' );
		ob_start();
		?>
		<div class="kq-card kq-portal-login">
			<h1 style="margin-top:0;font-size:1.5rem;"><?php echo esc_html( (string) $pf['account_login_title'] ); ?></h1>
			<p class="kq-muted"><?php echo esc_html( (string) $pf['account_login_subtitle'] ); ?></p>
			<?php kojaqom_render_citizen_auth_tabs( $acct_url, 'ورود به حساب کاربری' ); ?>
			<div class="kq-login-links">
				<a href="<?php echo esc_url( wp_lostpassword_url( $acct_url ) ); ?>">فراموشی رمز عبور؟</a>
			</div>
			<div class="kq-login-business-cta">
				<strong style="display:block;margin-bottom:0.25rem;font-size:0.95rem;">صاحب کسب‌وکار حضوری یا آنلاین در قم هستید؟</strong>
				<p class="kq-muted" style="margin:0 0 0.7rem;font-size:0.86rem;">برای ثبت درخواست ایجاد صفحه کسب‌وکار و دریافت پنل اختصاصی مدیریت کلیک کنید.</p>
				<a class="kq-btn kq-btn-primary" style="width:100%;" href="<?php echo esc_url( kojaqom_get_page_url( 'submit_place', 'submit-place' ) ); ?>">ثبت‌نام صاحبان کسب‌وکار و ایجاد کسب‌وکار ←</a>
			</div>
		</div>
		<?php
		return (string) ob_get_clean();
	}

	global $wpdb;
	$t             = kojaqom_get_tables();
	$user          = wp_get_current_user();
	$saved_mobile  = (string) get_user_meta( $user->ID, 'kojaqom_mobile', true );
	$sms_ready     = function_exists( 'kojaqom_is_sms_ready' ) && kojaqom_is_sms_ready();
	$comments      = get_comments(
		array(
			'user_id' => $user->ID,
			'number'  => 15,
		)
	);
	$recent_tickets = (array) $wpdb->get_results(
		$wpdb->prepare(
			"SELECT id, subject, category, status, updated_at FROM {$t['tickets']} WHERE reporter_user_id = %d AND owner_id = 0 ORDER BY id DESC LIMIT 5",
			(int) $user->ID
		)
	);
	$owner         = kojaqom_get_owner_by_wp_user( (int) $user->ID );
	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.25rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;">
		<div>
			<h1 style="margin:0;font-size:1.55rem;"><?php echo esc_html( (string) $pf['account_greeting_prefix'] ); ?> <?php echo esc_html( $user->display_name ); ?></h1>
			<p class="kq-muted" style="margin:0.25rem 0 0;"><?php echo esc_html( $user->user_email ); ?></p>
		</div>
		<div class="kq-action-row" style="margin-top:0;">
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( kojaqom_get_page_url( 'bookmarks', 'bookmarks' ) ); ?>">نشان‌شده‌ها</a>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( kojaqom_get_page_url( 'user_tickets', 'user-tickets' ) ); ?>">تیکت‌ها و گزارش‌های من</a>
			<?php if ( $owner ) : ?>
				<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( kojaqom_get_page_url( 'business_portal', 'business-portal' ) ); ?>">ورود به پنل کسب‌وکار</a>
			<?php else : ?>
				<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( kojaqom_get_page_url( 'submit_place', 'submit-place' ) ); ?>">ثبت‌نام و ایجاد کسب‌وکار</a>
			<?php endif; ?>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( wp_logout_url( home_url( '/' ) ) ); ?>">خروج</a>
		</div>
	</div>

	<div class="kq-portal-grid" style="margin-bottom:1.25rem;">
		<div class="kq-card">
			<h3 style="margin-top:0;">ویرایش مشخصات و تغییر رمز عبور</h3>
			<form class="kq-form-grid" data-kq-account-profile-form>
				<div class="kq-field kq-field-full">
					<label>نام نمایشی *</label>
					<input type="text" name="display_name" class="kq-input" required minlength="2" value="<?php echo esc_attr( (string) $user->display_name ); ?>" />
				</div>
				<div class="kq-field">
					<label>رمز عبور فعلی (فقط هنگام تغییر رمز)</label>
					<input type="password" name="current_password" dir="ltr" class="kq-input" autocomplete="current-password" placeholder="••••••••" />
				</div>
				<div class="kq-field">
					<label>رمز عبور جدید (حداقل ۸ کاراکتر)</label>
					<input type="password" name="new_password" dir="ltr" class="kq-input" minlength="8" autocomplete="new-password" placeholder="در صورت عدم تغییر خالی بگذارید" />
				</div>
				<div class="kq-field-full" style="display:flex;gap:0.65rem;align-items:center;flex-wrap:wrap;">
					<button type="submit" class="kq-btn kq-btn-primary">ذخیره تغییرات پروفایل</button>
					<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
				</div>
			</form>
		</div>

		<?php if ( ! user_can( $user->ID, 'manage_options' ) ) : ?>
			<div class="kq-card" data-kq-account-mobile-box data-sms-ready="<?php echo $sms_ready ? '1' : '0'; ?>">
				<h3 style="margin-top:0;"><?php echo $sms_ready ? 'تایید شماره موبایل جهت ورود پیامکی (OTP)' : 'شماره موبایل حساب کاربری'; ?></h3>
				<p class="kq-muted" style="margin:0 0 0.75rem;font-size:0.86rem;">
					<?php
					echo esc_html(
						$sms_ready
							? 'برای جلوگیری از ثبت شماره دیگران، هنگام اتصال یا تغییر موبایل کد تایید ۶ رقمی پیامک می‌شود.'
							: 'ثبت شماره موبایل جهت پیگیری سریع‌تر تیکت‌ها و گزارش‌ها (یکتا در کل سامانه).'
					);
					?>
				</p>
				<form class="kq-inline-reply" data-kq-mobile-send-form style="flex-wrap:wrap;">
					<input type="tel" name="phone" dir="ltr" class="kq-input" style="max-width:240px;" value="<?php echo esc_attr( $saved_mobile ); ?>" placeholder="09123456789" required />
					<button type="submit" class="kq-btn kq-btn-primary"><?php echo $sms_ready ? 'ارسال کد تایید' : 'ذخیره شماره موبایل'; ?></button>
				</form>
				<?php if ( $sms_ready ) : ?>
					<form class="kq-inline-reply" data-kq-mobile-confirm-form hidden style="margin-top:0.65rem;flex-wrap:wrap;">
						<input type="hidden" name="phone" value="" />
						<input type="text" name="code" dir="ltr" inputmode="numeric" maxlength="6" class="kq-input" style="max-width:190px;" placeholder="کد ۶ رقمی" required />
						<button type="submit" class="kq-btn kq-btn-primary">تایید و ثبت موبایل</button>
					</form>
				<?php endif; ?>
				<div class="kq-form-status" role="status" aria-live="polite" data-kq-mobile-status style="margin-top:0.5rem;"></div>
			</div>
		<?php endif; ?>
	</div>

	<div class="kq-portal-grid">
		<div class="kq-card">
			<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.65rem;">
				<h3 style="margin:0;">آخرین تیکت‌ها و گزارش‌های تخلف من</h3>
				<a class="kq-link" style="font-size:0.86rem;" href="<?php echo esc_url( kojaqom_get_page_url( 'user_tickets', 'user-tickets' ) ); ?>">مشاهده همه و ثبت تیکت جدید ←</a>
			</div>
			<?php if ( empty( $recent_tickets ) ) : ?>
				<p class="kq-muted" style="margin:0;">تاکنون تیکت یا گزارش تخلفی ثبت نکرده‌اید.</p>
			<?php else : ?>
				<ul class="kq-simple-list">
					<?php foreach ( $recent_tickets as $rtk ) : ?>
						<li>
							<a href="<?php echo esc_url( kojaqom_get_page_url( 'user_tickets', 'user-tickets' ) ); ?>">#<?php echo esc_html( (string) $rtk->id ); ?> — <?php echo esc_html( (string) $rtk->subject ); ?></a>
							<span class="kq-badge"><?php echo esc_html( kojaqom_label( 'ticket_status', (string) $rtk->status ) ); ?></span>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
		</div>

		<div class="kq-card">
			<h3 style="margin-top:0;"><?php echo esc_html( (string) $pf['account_reviews_heading'] ); ?></h3>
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
	</div>
	<?php
	return (string) ob_get_clean();
}

/**
 * [kojaqom_user_tickets] - Authenticated Regular User Tickets & Business Violation Reporting Page.
 */
function kojaqom_shortcode_user_tickets(): string {
	$base_url      = kojaqom_get_page_url( 'user_tickets', 'user-tickets' );
	$raw_place_id  = isset( $_GET['report_place'] ) ? absint( wp_unslash( $_GET['report_place'] ) ) : 0;
	$target_place  = null;
	if (
		$raw_place_id > 0
		&& 'kojaqom_place' === get_post_type( $raw_place_id )
		&& 'publish' === get_post_status( $raw_place_id )
		&& ! ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $raw_place_id ) )
	) {
		$target_place = get_post( $raw_place_id );
	}
	$current_url = $target_place instanceof WP_Post ? add_query_arg( 'report_place', (int) $target_place->ID, $base_url ) : $base_url;

	if ( ! is_user_logged_in() ) {
		ob_start();
		?>
		<div class="kq-card kq-portal-login">
			<h1 style="margin-top:0;font-size:1.45rem;">ثبت تیکت و گزارش تخلف کسب‌وکار</h1>
			<?php if ( $target_place instanceof WP_Post ) : ?>
				<div class="kq-lock-banner" style="padding:0.85rem 1rem;border-radius:10px;margin-bottom:1rem;">
					<strong style="display:block;color:#991b1b;margin-bottom:0.25rem;">⚠ گزارش تخلف درباره: <?php echo esc_html( get_the_title( $target_place ) ); ?></strong>
					<p style="margin:0;font-size:0.88rem;color:#450a0a;">برای ثبت گزارش تخلف و پیگیری پاسخ واحد نظارت، ابتدا وارد شوید یا در کمتر از ۳۰ ثانیه ثبت‌نام کنید. پس از ورود به‌طور خودکار به فرم تیکت این کسب‌وکار هدایت می‌شوید.</p>
				</div>
			<?php else : ?>
				<p class="kq-muted">برای ثبت تیکت پشتیبانی، گزارش تخلف کسب‌وکارها و مشاهده پاسخ کارشناسان، وارد حساب خود شوید یا حساب کاربری جدید بسازید.</p>
			<?php endif; ?>
			<?php kojaqom_render_citizen_auth_tabs( $current_url, 'ورود و ادامه به صفحه تیکت' ); ?>
			<div class="kq-login-links">
				<a href="<?php echo esc_url( wp_lostpassword_url( $current_url ) ); ?>">فراموشی رمز عبور؟</a>
				<?php if ( $target_place instanceof WP_Post ) : ?>
					<span>•</span>
					<a href="<?php echo esc_url( get_permalink( $target_place ) ); ?>">بازگشت به صفحه کسب‌وکار</a>
				<?php endif; ?>
			</div>
		</div>
		<?php
		return (string) ob_get_clean();
	}

	global $wpdb;
	$t            = kojaqom_get_tables();
	$user         = wp_get_current_user();
	$uid          = (int) $user->ID;
	$saved_mobile = (string) get_user_meta( $uid, 'kojaqom_mobile', true );
	$reasons      = function_exists( 'kojaqom_get_violation_report_reasons' ) ? kojaqom_get_violation_report_reasons() : array();

	$blocked_ids   = function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ? kojaqom_get_hidden_or_blocked_place_ids() : array();
	$all_places_q  = array(
		'post_type'      => 'kojaqom_place',
		'post_status'    => 'publish',
		'posts_per_page' => 200,
		'orderby'        => 'title',
		'order'          => 'ASC',
		'no_found_rows'  => true,
	);
	if ( ! empty( $blocked_ids ) ) {
		$all_places_q['post__not_in'] = $blocked_ids;
	}
	$selectable_places = get_posts( $all_places_q );

	$tk_page  = max( 1, absint( $_GET['utk_page'] ?? 1 ) );
	$tk_pp    = 10;
	$tk_total = (int) $wpdb->get_var(
		$wpdb->prepare(
			"SELECT COUNT(*) FROM {$t['tickets']} WHERE reporter_user_id = %d AND owner_id = 0",
			$uid
		)
	);
	$tickets  = (array) $wpdb->get_results(
		$wpdb->prepare(
			"SELECT * FROM {$t['tickets']} WHERE reporter_user_id = %d AND owner_id = 0 ORDER BY id DESC LIMIT %d OFFSET %d",
			$uid,
			$tk_pp,
			( $tk_page - 1 ) * $tk_pp
		)
	);

	ob_start();
	?>
	<div class="kq-card" style="margin-bottom:1.25rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;">
		<div>
			<h1 style="margin:0;font-size:1.5rem;">تیکت‌ها و گزارش تخلف کسب‌وکار</h1>
			<p class="kq-muted" style="margin:0.25rem 0 0;">کاربر گرامی <?php echo esc_html( $user->display_name ); ?> — گزارش‌های شما به‌صورت محرمانه بررسی و نتیجه از همین بخش اعلام می‌شود.</p>
		</div>
		<div class="kq-action-row" style="margin-top:0;">
			<?php if ( $target_place instanceof WP_Post ) : ?>
				<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( get_permalink( $target_place ) ); ?>">← بازگشت به <?php echo esc_html( get_the_title( $target_place ) ); ?></a>
			<?php endif; ?>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( kojaqom_get_page_url( 'account', 'my-account' ) ); ?>">حساب کاربری من</a>
		</div>
	</div>

	<div class="kq-portal-grid">
		<section class="kq-card">
			<h2 style="margin-top:0;"><?php echo $target_place instanceof WP_Post ? '⚠ ثبت تیکت گزارش تخلف کسب‌وکار' : 'ارسال تیکت جدید / گزارش تخلف'; ?></h2>

			<?php if ( $target_place instanceof WP_Post ) :
				$tp_is_online = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( (int) $target_place->ID );
				?>
				<div class="kq-report-target-strip">
					<div>
						<span class="kq-badge kq-badge-danger">کسب‌وکار مورد گزارش</span>
						<?php if ( $tp_is_online ) : ?>
							<span class="kq-badge kq-badge-indigo">کسب‌وکار آنلاین قم</span>
						<?php endif; ?>
						<strong style="display:block;font-size:1.05rem;margin-top:0.35rem;"><?php echo esc_html( get_the_title( $target_place ) ); ?></strong>
						<p class="kq-muted" style="margin:0.25rem 0 0;font-size:0.84rem;">هویت شما و جزئیات این تیکت کاملاً محرمانه بوده و برای صاحب کسب‌وکار نمایش داده نخواهد شد.</p>
					</div>
					<a class="kq-btn kq-btn-outline" style="padding:0.35rem 0.75rem;font-size:0.82rem;" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( get_permalink( $target_place ) ); ?>">مشاهده صفحه ↗</a>
				</div>
			<?php endif; ?>

			<form class="kq-form-grid" data-kq-user-ticket>
				<input type="text" name="_kq_hp" class="kq-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
				<div class="kq-field">
					<label>نوع تیکت *</label>
					<select name="category" class="kq-select" data-kq-user-ticket-category>
						<option value="violation_report" <?php selected( true, $target_place instanceof WP_Post ); ?>>⚠ گزارش تخلف کسب‌وکار</option>
						<option value="user_support" <?php selected( false, $target_place instanceof WP_Post ); ?>>تیکت پشتیبانی عمومی کاربر</option>
					</select>
				</div>
				<div class="kq-field">
					<label>شماره تماس جهت پیگیری (اختیاری)</label>
					<input type="tel" name="contact_phone" dir="ltr" class="kq-input" value="<?php echo esc_attr( $saved_mobile ); ?>" placeholder="09123456789" />
				</div>

				<div class="kq-field-full kq-form-grid" data-kq-user-ticket-violation-fields style="gap:0.85rem;">
					<div class="kq-field">
						<label>کسب‌وکار متخلف *</label>
						<select name="place_id" class="kq-select" data-kq-user-ticket-place <?php echo $target_place instanceof WP_Post ? 'required' : ''; ?>>
							<option value="">— انتخاب کسب‌وکار —</option>
							<?php foreach ( (array) $selectable_places as $sp ) : ?>
								<option value="<?php echo esc_attr( (string) $sp->ID ); ?>" <?php selected( $target_place instanceof WP_Post ? (int) $target_place->ID : 0, (int) $sp->ID ); ?>>
									<?php echo esc_html( get_the_title( $sp ) ); ?>
								</option>
							<?php endforeach; ?>
						</select>
					</div>
					<div class="kq-field">
						<label>موضوع تخلف *</label>
						<select name="violation_reason" class="kq-select">
							<?php foreach ( $reasons as $r_key => $r_lbl ) : ?>
								<option value="<?php echo esc_attr( $r_key ); ?>"><?php echo esc_html( $r_lbl ); ?></option>
							<?php endforeach; ?>
						</select>
					</div>
				</div>

				<div class="kq-field-full">
					<label>عنوان تیکت *</label>
					<input
						type="text"
						name="subject"
						class="kq-input"
						required
						value="<?php echo esc_attr( $target_place instanceof WP_Post ? 'گزارش تخلف کسب‌وکار: ' . get_the_title( $target_place ) : '' ); ?>"
						placeholder="مثال: گران‌فروشی یا عدم تحویل سفارش"
					/>
				</div>
				<div class="kq-field-full">
					<label>شرح کامل تخلف یا توضیحات (لطفاً تاریخ، جزئیات و مستندات را دقیق بنویسید) *</label>
					<textarea name="body" rows="5" class="kq-input" required placeholder="شرح دقیق ماجرا، تاریخ مراجعه یا سفارش و جزئیات تخلف را بنویسید..."></textarea>
				</div>
				<?php kojaqom_render_turnstile_widget(); ?>
				<div class="kq-field-full">
					<button type="submit" class="kq-btn kq-btn-primary">ارسال تیکت و ثبت گزارش</button>
					<div class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></div>
				</div>
			</form>
		</section>

		<section class="kq-card">
			<h2 style="margin-top:0;">تیکت‌ها و گزارش‌های ثبت‌شده من (<?php echo esc_html( number_format_i18n( $tk_total ) ); ?>)</h2>
			<?php if ( empty( $tickets ) ) : ?>
				<p class="kq-muted">تاکنون تیکت یا گزارش تخلفی ثبت نکرده‌اید.</p>
			<?php else : ?>
				<div class="kq-tickets-list">
					<?php foreach ( $tickets as $tk ) :
						$msgs      = (array) $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['ticket_messages']} WHERE ticket_id = %d ORDER BY id ASC", (int) $tk->id ) );
						$is_viol   = 'violation_report' === (string) $tk->category;
						$tk_pid    = ! empty( $tk->place_id ) ? (int) $tk->place_id : 0;
						?>
						<div class="kq-ticket-thread">
							<div class="kq-ticket-head">
								<div>
									<strong>#<?php echo esc_html( (string) $tk->id ); ?> — <?php echo esc_html( $tk->subject ); ?></strong>
									<div style="margin-top:0.35rem;display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;">
										<span class="kq-badge <?php echo $is_viol ? 'kq-badge-danger' : 'kq-badge-teal'; ?>"><?php echo esc_html( kojaqom_label( 'ticket_category', (string) $tk->category ) ); ?></span>
										<span class="kq-badge"><?php echo esc_html( kojaqom_label( 'ticket_status', (string) $tk->status ) ); ?></span>
										<small class="kq-muted"><?php echo esc_html( kojaqom_jdate( (string) $tk->updated_at, true ) ); ?></small>
									</div>
								</div>
								<?php if ( $tk_pid > 0 && 'publish' === get_post_status( $tk_pid ) && ! ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $tk_pid ) ) ) : ?>
									<a class="kq-link" style="font-size:0.84rem;" href="<?php echo esc_url( get_permalink( $tk_pid ) ); ?>">صفحه کسب‌وکار ↗</a>
								<?php endif; ?>
							</div>
							<div class="kq-ticket-msgs">
								<?php foreach ( $msgs as $m ) : ?>
									<div class="kq-msg <?php echo 'admin' === $m->sender_role ? 'is-admin' : 'is-owner'; ?>">
										<small><strong><?php echo esc_html( 'admin' === $m->sender_role ? 'پشتیبانی و نظارت کجاقم' : $m->sender_name ); ?></strong> — <?php echo esc_html( kojaqom_jdate( (string) $m->created_at, true ) ); ?></small>
										<p style="white-space:pre-line;"><?php echo esc_html( $m->body ); ?></p>
									</div>
								<?php endforeach; ?>
							</div>
							<?php if ( 'closed' !== (string) $tk->status ) : ?>
								<form class="kq-inline-reply" data-kq-user-ticket-reply="<?php echo esc_attr( (string) $tk->id ); ?>">
									<input type="text" name="body" class="kq-input" placeholder="ارسال توضیحات تکمیلی یا پاسخ به پشتیبانی..." required />
									<button type="submit" class="kq-btn kq-btn-outline">ارسال پاسخ</button>
									<span class="kq-form-status" role="status" aria-live="polite" data-kq-form-status></span>
								</form>
							<?php else : ?>
								<p class="kq-muted" style="margin:0.5rem 0 0;font-size:0.84rem;">این تیکت توسط تیم پشتیبانی بررسی و بسته شده است.</p>
							<?php endif; ?>
						</div>
					<?php endforeach; ?>
				</div>
				<?php
				$tk_pages = (int) ceil( $tk_total / $tk_pp );
				if ( $tk_pages > 1 ) :
					?>
					<div class="kq-action-row" style="margin-top:0.85rem;">
						<?php for ( $p = 1; $p <= $tk_pages; $p++ ) : ?>
							<a class="kq-btn <?php echo $p === $tk_page ? 'kq-btn-primary' : 'kq-btn-outline'; ?>" style="padding:0.35rem 0.7rem;font-size:0.85rem;" href="<?php echo esc_url( add_query_arg( 'utk_page', $p, $current_url ) ); ?>"><?php echo esc_html( (string) $p ); ?></a>
						<?php endfor; ?>
					</div>
				<?php endif; ?>
			<?php endif; ?>
		</section>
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
		$owners = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d AND verified = 1 AND is_blocked = 0", $owner_id ) );
	} else {
		if ( '' !== $brand_q ) {
			$like        = '%' . $wpdb->esc_like( $brand_q ) . '%';
			$total_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['owners']} WHERE verified = 1 AND is_blocked = 0 AND (brand_name LIKE %s OR name LIKE %s)", $like, $like ) );
			$total_pages = max( 1, (int) ceil( $total_count / $per_page ) );
			$brands_page = min( $brands_page, $total_pages );
			$owners      = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT * FROM {$t['owners']} WHERE verified = 1 AND is_blocked = 0 AND (brand_name LIKE %s OR name LIKE %s) ORDER BY id DESC LIMIT %d OFFSET %d",
					$like,
					$like,
					$per_page,
					( $brands_page - 1 ) * $per_page
				)
			);
		} else {
			$total_count = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['owners']} WHERE verified = 1 AND is_blocked = 0" );
			$total_pages = max( 1, (int) ceil( $total_count / $per_page ) );
			$brands_page = min( $brands_page, $total_pages );
			$owners      = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT * FROM {$t['owners']} WHERE verified = 1 AND is_blocked = 0 ORDER BY id DESC LIMIT %d OFFSET %d",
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

	$brand_blocked_ids = function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ? kojaqom_get_hidden_or_blocked_place_ids() : array();
	echo '<div class="kq-grid-3">';
	foreach ( $owners as $o ) {
		$branches_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['branches']} WHERE owner_id = %d AND status = 'active'", (int) $o->id ) );
		$brand_place_q  = array(
			'post_type'      => 'kojaqom_place',
			'post_status'    => 'publish',
			'posts_per_page' => 5,
			'meta_query'     => array( array( 'key' => '_kojaqom_owner_id', 'value' => (int) $o->id ) ),
		);
		if ( ! empty( $brand_blocked_ids ) ) {
			$brand_place_q['post__not_in'] = $brand_blocked_ids;
		}
		$places = get_posts( $brand_place_q );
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
