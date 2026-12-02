<?php
/**
 * CRM Analytics Dashboard & Secure UTF-8 BOM CSV Exporter (`kojaqom-crm-reports`).
 *
 * Gated strictly by `kojaqom_view_reports` capability + nonce verification on exports.
 * Protects CSV fields against spreadsheet formula injection (`=`, `+`, `-`, `@`).
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Neutralize spreadsheet formula injection characters before writing a CSV cell.
 */
function kojaqom_csv_safe_cell( $value ): string {
	$str = (string) $value;
	$str = str_replace( array( "\r\n", "\r", "\n" ), ' ', $str );
	if ( '' !== $str && in_array( $str[0], array( '=', '+', '-', '@', "\t" ), true ) ) {
		$str = "'" . $str;
	}
	return $str;
}

/**
 * Handle 1-click CSV download requests for Leads, Owners, and Campaigns.
 */
add_action(
	'admin_init',
	static function (): void {
		if ( ! is_admin() || empty( $_GET['kojaqom_export_csv'] ) ) {
			return;
		}

		if ( ! current_user_can( 'kojaqom_view_reports' ) ) {
			wp_die( 'دسترسی غیرمجاز به خروجی گزارش‌ها.' );
		}

		$type = sanitize_key( wp_unslash( $_GET['kojaqom_export_csv'] ) );
		check_admin_referer( 'kojaqom_export_csv_' . $type );

		global $wpdb;
		$t = kojaqom_get_tables();

		$allowed_types = array( 'leads', 'owners', 'campaigns', 'payments', 'tickets', 'communications' );
		if ( ! in_array( $type, $allowed_types, true ) ) {
			wp_die( 'نوع خروجی نامعتبر است.' );
		}

		$filename = sprintf( 'kojaqom-%s-%s.csv', $type, gmdate( 'Y-m-d' ) );
		nocache_headers();
		header( 'Content-Type: text/csv; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="' . $filename . '"' );

		$out = fopen( 'php://output', 'w' );
		if ( false === $out ) {
			exit;
		}

		// UTF-8 BOM for clean Persian rendering in Microsoft Excel.
		fwrite( $out, "\xEF\xBB\xBF" );

		$from_date = isset( $_GET['from_date'] ) ? sanitize_text_field( wp_unslash( $_GET['from_date'] ) ) : '';
		$to_date   = isset( $_GET['to_date'] ) ? sanitize_text_field( wp_unslash( $_GET['to_date'] ) ) : '';
		if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $from_date ) ) {
			$from_date = '';
		}
		if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $to_date ) ) {
			$to_date = '';
		}
		$date_where = array();
		$date_args  = array();
		if ( '' !== $from_date ) {
			$date_where[] = 'created_at >= %s';
			$date_args[]  = $from_date . ' 00:00:00';
		}
		if ( '' !== $to_date ) {
			$date_where[] = 'created_at <= %s';
			$date_args[]  = $to_date . ' 23:59:59';
		}
		$where_clause = ! empty( $date_where ) ? ' WHERE ' . implode( ' AND ', $date_where ) : '';

		$fetch_rows = static function ( string $table ) use ( $wpdb, $where_clause, $date_args ): array {
			$sql = "SELECT * FROM {$table}{$where_clause} ORDER BY id DESC LIMIT 5000";
			return ! empty( $date_args )
				? (array) $wpdb->get_results( $wpdb->prepare( $sql, ...$date_args ) )
				: (array) $wpdb->get_results( $sql );
		};

		if ( 'leads' === $type ) {
			fputcsv( $out, array( 'ID', 'نام مکان', 'مالک', 'تلفن', 'نوع', 'مرحله CRM', 'امتیاز اولویت', 'ارزش تخمینی', 'مسئول', 'تاریخ ثبت (شمسی)' ) );
			$rows = $fetch_rows( $t['leads'] );
			foreach ( $rows as $r ) {
				fputcsv(
					$out,
					array(
						(int) $r->id,
						kojaqom_csv_safe_cell( $r->business_name ),
						kojaqom_csv_safe_cell( $r->owner_name ),
						kojaqom_csv_safe_cell( $r->phone ),
						kojaqom_csv_safe_cell( kojaqom_label( 'place_type', (string) $r->place_type ) ),
						kojaqom_csv_safe_cell( $r->crm_stage ),
						(int) $r->priority_score,
						(int) $r->estimated_value,
						kojaqom_csv_safe_cell( $r->assigned_to ),
						kojaqom_jdate( (string) $r->created_at ),
					)
				);
			}
		} elseif ( 'owners' === $type ) {
			fputcsv( $out, array( 'ID', 'نام مالک', 'برند', 'تلفن', 'ایمیل', 'پکیج', 'انقضای پکیج (شمسی)', 'تاییدشده', 'شناسه کاربر WP' ) );
			$rows = $fetch_rows( $t['owners'] );
			foreach ( $rows as $r ) {
				fputcsv(
					$out,
					array(
						(int) $r->id,
						kojaqom_csv_safe_cell( $r->name ),
						kojaqom_csv_safe_cell( $r->brand_name ),
						kojaqom_csv_safe_cell( $r->phone ),
						kojaqom_csv_safe_cell( $r->email ),
						kojaqom_csv_safe_cell( $r->plan_type ),
						kojaqom_jdate( (string) $r->plan_expires_at ),
						! empty( $r->verified ) ? 'بله' : 'خیر',
						(int) $r->wp_user_id,
					)
				);
			}
		} elseif ( 'campaigns' === $type ) {
			fputcsv( $out, array( 'ID', 'عنوان کمپین', 'شناسه مکان', 'جایگاه', 'وضعیت', 'بودجه (تومان)', 'نمایش (Impressions)', 'کلیک (Clicks)', 'انقضا (شمسی)' ) );
			$rows = $fetch_rows( $t['campaigns'] );
			foreach ( $rows as $r ) {
				fputcsv(
					$out,
					array(
						(int) $r->id,
						kojaqom_csv_safe_cell( $r->title ),
						(int) $r->place_id,
						kojaqom_csv_safe_cell( $r->slot_type ),
						kojaqom_csv_safe_cell( $r->status ),
						(int) $r->budget_toman,
						(int) $r->impressions,
						(int) $r->clicks,
						kojaqom_jdate( (string) $r->end_date ),
					)
				);
			}
		} elseif ( 'payments' === $type ) {
			fputcsv( $out, array( 'ID', 'شناسه مالک', 'شناسه مکان', 'پکیج', 'مبلغ (تومان)', 'درگاه', 'کد رهگیری (RefID)', 'شماره کارت', 'وضعیت', 'تاریخ (شمسی)' ) );
			$rows = $fetch_rows( $t['payments'] );
			foreach ( $rows as $r ) {
				fputcsv(
					$out,
					array(
						(int) $r->id,
						(int) $r->owner_id,
						(int) $r->place_id,
						kojaqom_csv_safe_cell( $r->plan_type ),
						(int) $r->amount_toman,
						kojaqom_csv_safe_cell( $r->gateway ),
						kojaqom_csv_safe_cell( $r->ref_id ),
						kojaqom_csv_safe_cell( $r->card_pan ),
						kojaqom_csv_safe_cell( $r->status ),
						kojaqom_jdate( (string) ( $r->verified_at ?: $r->created_at ), true ),
					)
				);
			}
		} elseif ( 'tickets' === $type ) {
			fputcsv( $out, array( 'ID', 'موضوع', 'دسته‌بندی', 'اولویت', 'وضعیت', 'شناسه مالک', 'شناسه مکان', 'مسئول', 'تاریخ ثبت (شمسی)', 'آخرین بروزرسانی (شمسی)' ) );
			$rows = $fetch_rows( $t['tickets'] );
			foreach ( $rows as $r ) {
				fputcsv(
					$out,
					array(
						(int) $r->id,
						kojaqom_csv_safe_cell( $r->subject ),
						kojaqom_csv_safe_cell( kojaqom_label( 'ticket_category', (string) $r->category ) ),
						kojaqom_csv_safe_cell( kojaqom_label( 'ticket_priority', (string) $r->priority ) ),
						kojaqom_csv_safe_cell( kojaqom_label( 'ticket_status', (string) $r->status ) ),
						(int) $r->owner_id,
						(int) ( $r->place_id ?? 0 ),
						kojaqom_csv_safe_cell( $r->assigned_to ),
						kojaqom_jdate( (string) $r->created_at, true ),
						kojaqom_jdate( (string) $r->updated_at, true ),
					)
				);
			}
		} elseif ( 'communications' === $type ) {
			fputcsv( $out, array( 'ID', 'نوع ارتباط', 'جهت', 'نام مخاطب', 'اطلاعات تماس', 'موضوع', 'خلاصه', 'کارشناس', 'وضعیت مطالعه', 'تاریخ (شمسی)' ) );
			$rows = $fetch_rows( $t['communications'] );
			foreach ( $rows as $r ) {
				fputcsv(
					$out,
					array(
						(int) $r->id,
						kojaqom_csv_safe_cell( kojaqom_label( 'comm_type', (string) $r->comm_type ) ),
						'outbound' === (string) $r->direction ? 'خروجی' : 'ورودی',
						kojaqom_csv_safe_cell( $r->target_name ),
						kojaqom_csv_safe_cell( $r->contact_info ),
						kojaqom_csv_safe_cell( $r->subject ),
						kojaqom_csv_safe_cell( $r->summary ),
						kojaqom_csv_safe_cell( $r->agent_name ),
						! empty( $r->is_read ) ? 'خوانده‌شده' : 'خوانده‌نشده',
						kojaqom_jdate( (string) $r->created_at, true ),
					)
				);
			}
		}

		fclose( $out );
		exit;
	}
);

/**
 * Render the CRM Analytics & Reports subpage (`kojaqom-crm-reports`).
 */
function kojaqom_admin_render_reports(): void {
	if ( ! current_user_can( 'kojaqom_view_reports' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}

	global $wpdb;
	$t = kojaqom_get_tables();

	$from_date = isset( $_GET['from_date'] ) ? sanitize_text_field( wp_unslash( $_GET['from_date'] ) ) : '';
	$to_date   = isset( $_GET['to_date'] ) ? sanitize_text_field( wp_unslash( $_GET['to_date'] ) ) : '';
	if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $from_date ) ) {
		$from_date = '';
	}
	if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $to_date ) ) {
		$to_date = '';
	}

	$date_conds = array();
	$date_args  = array();
	if ( '' !== $from_date ) {
		$date_conds[] = 'created_at >= %s';
		$date_args[]  = $from_date . ' 00:00:00';
	}
	if ( '' !== $to_date ) {
		$date_conds[] = 'created_at <= %s';
		$date_args[]  = $to_date . ' 23:59:59';
	}
	$where_only = ! empty( $date_conds ) ? ' WHERE ' . implode( ' AND ', $date_conds ) : '';
	$and_clause = ! empty( $date_conds ) ? ' AND ' . implode( ' AND ', $date_conds ) : '';

	$run_var = static function ( string $sql ) use ( $wpdb, $date_args ) {
		return ! empty( $date_args ) ? $wpdb->get_var( $wpdb->prepare( $sql, ...$date_args ) ) : $wpdb->get_var( $sql );
	};
	$run_row = static function ( string $sql ) use ( $wpdb, $date_args ) {
		return ! empty( $date_args ) ? $wpdb->get_row( $wpdb->prepare( $sql, ...$date_args ) ) : $wpdb->get_row( $sql );
	};
	$run_res = static function ( string $sql ) use ( $wpdb, $date_args ) {
		return ! empty( $date_args ) ? $wpdb->get_results( $wpdb->prepare( $sql, ...$date_args ) ) : $wpdb->get_results( $sql );
	};

	$total_leads     = (int) $run_var( "SELECT COUNT(*) FROM {$t['leads']}{$where_only}" );
	$converted_leads = (int) $run_var( "SELECT COUNT(*) FROM {$t['leads']} WHERE created_place_id IS NOT NULL AND created_place_id > 0{$and_clause}" );
	$conversion_rate = $total_leads > 0 ? round( ( $converted_leads / $total_leads ) * 100, 1 ) : 0.0;

	$vip_owners = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['owners']} WHERE plan_type IN ('featured','vip')" );
	$camp_agg   = $run_row( "SELECT COALESCE(SUM(budget_toman),0) AS total_budget, COALESCE(SUM(impressions),0) AS total_imp, COALESCE(SUM(clicks),0) AS total_clicks FROM {$t['campaigns']}{$where_only}" );
	$geo_agg    = $wpdb->get_row( "SELECT COALESCE(SUM(views_count),0) AS views, COALESCE(SUM(phone_clicks),0) AS phones, COALESCE(SUM(map_clicks),0) AS maps, COALESCE(SUM(social_clicks),0) AS social FROM {$t['place_geo']}" );

	$stage_rows = $run_res( "SELECT crm_stage, COUNT(*) AS cnt FROM {$t['leads']}{$where_only} GROUP BY crm_stage ORDER BY cnt DESC" );
	$top_places = $wpdb->get_results(
		"SELECT g.place_id, p.post_title, g.views_count, g.phone_clicks, g.map_clicks, g.social_clicks, g.rating, g.is_promoted
		 FROM {$t['place_geo']} g
		 INNER JOIN {$wpdb->posts} p ON p.ID = g.place_id
		 WHERE p.post_status = 'publish' AND p.post_type = 'kojaqom_place'
		 ORDER BY (g.views_count + g.phone_clicks * 5 + g.map_clicks * 3) DESC
		 LIMIT 10"
	);

	$stage_labels = array(
		'new_lead'       => 'سرنخ جدید',
		'contacted'      => 'تماس گرفته شد',
		'awaiting_docs'  => 'در انتظار مدارک',
		'published_free' => 'انتشار رایگان',
		'upsell_pitched' => 'پیشنهاد VIP',
		'active_vip'     => 'مشتری VIP فعال',
		'rejected'       => 'رد شده',
	);

	$range_q = array();
	if ( '' !== $from_date ) {
		$range_q['from_date'] = $from_date;
	}
	if ( '' !== $to_date ) {
		$range_q['to_date'] = $to_date;
	}
	$leads_csv_url     = wp_nonce_url( add_query_arg( array_merge( array( 'page' => 'kojaqom-crm-reports', 'kojaqom_export_csv' => 'leads' ), $range_q ), admin_url( 'admin.php' ) ), 'kojaqom_export_csv_leads' );
	$owners_csv_url    = wp_nonce_url( add_query_arg( array_merge( array( 'page' => 'kojaqom-crm-reports', 'kojaqom_export_csv' => 'owners' ), $range_q ), admin_url( 'admin.php' ) ), 'kojaqom_export_csv_owners' );
	$campaigns_csv_url = wp_nonce_url( add_query_arg( array_merge( array( 'page' => 'kojaqom-crm-reports', 'kojaqom_export_csv' => 'campaigns' ), $range_q ), admin_url( 'admin.php' ) ), 'kojaqom_export_csv_campaigns' );
	$payments_csv_url  = wp_nonce_url( add_query_arg( array_merge( array( 'page' => 'kojaqom-crm-reports', 'kojaqom_export_csv' => 'payments' ), $range_q ), admin_url( 'admin.php' ) ), 'kojaqom_export_csv_payments' );
	$tickets_csv_url   = wp_nonce_url( add_query_arg( array_merge( array( 'page' => 'kojaqom-crm-reports', 'kojaqom_export_csv' => 'tickets' ), $range_q ), admin_url( 'admin.php' ) ), 'kojaqom_export_csv_tickets' );
	$comms_csv_url     = wp_nonce_url( add_query_arg( array_merge( array( 'page' => 'kojaqom-crm-reports', 'kojaqom_export_csv' => 'communications' ), $range_q ), admin_url( 'admin.php' ) ), 'kojaqom_export_csv_communications' );

	$paid_revenue = (int) $run_var( "SELECT COALESCE(SUM(amount_toman),0) FROM {$t['payments']} WHERE status = 'paid'{$and_clause}" );
	$recent_txs   = $run_res( "SELECT * FROM {$t['payments']}{$where_only} ORDER BY id DESC LIMIT 20" );
	$owner_labels = array();
	if ( ! empty( $recent_txs ) ) {
		$tx_owner_ids = array_values( array_unique( array_filter( array_map( static fn( $row ) => (int) $row->owner_id, $recent_txs ) ) ) );
		if ( ! empty( $tx_owner_ids ) ) {
			$ph        = implode( ',', array_fill( 0, count( $tx_owner_ids ), '%d' ) );
			$owner_res = $wpdb->get_results( $wpdb->prepare( "SELECT id, name, brand_name FROM {$t['owners']} WHERE id IN ({$ph})", ...$tx_owner_ids ) );
			foreach ( (array) $owner_res as $orow ) {
				$owner_labels[ (int) $orow->id ] = (string) ( $orow->brand_name ?: $orow->name );
			}
		}
	}

	$has_range     = ( '' !== $from_date || '' !== $to_date );
	$range_scope   = $has_range ? 'بازه انتخابی' : 'کل دوره';
	$alltime_scope = 'آمار تجمعی کل دوره';

	$ctr = ( $camp_agg && (int) $camp_agg->total_imp > 0 )
		? round( ( (int) $camp_agg->total_clicks / (int) $camp_agg->total_imp ) * 100, 2 )
		: 0.0;
	?>
	<div class="wrap">
		<h1>گزارش‌های تحلیلی CRM، تراکنش‌های مالی و خروجی CSV</h1>

		<div class="card" style="max-width:1040px;margin:16px 0;padding:14px 18px;">
			<form method="get" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px;">
				<input type="hidden" name="page" value="kojaqom-crm-reports" />
				<strong>بازه زمانی گزارش و خروجی CSV:</strong>
				<label>از تاریخ: <input type="date" name="from_date" value="<?php echo esc_attr( $from_date ); ?>" /></label>
				<label>تا تاریخ: <input type="date" name="to_date" value="<?php echo esc_attr( $to_date ); ?>" /></label>
				<button type="submit" class="button button-primary">اعمال بازه</button>
				<?php if ( $has_range ) : ?>
					<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-reports' ) ); ?>">حذف فیلتر تاریخ</a>
				<?php endif; ?>
			</form>
			<h2 style="margin-top:0;">خروجی اکسل (CSV با پشتیبانی کامل حروف فارسی UTF-8)</h2>
			<p style="display:flex;flex-wrap:wrap;gap:6px;">
				<a class="button button-primary" href="<?php echo esc_url( $leads_csv_url ); ?>">خروجی CSV سرنخ‌ها</a>
				<a class="button" href="<?php echo esc_url( $owners_csv_url ); ?>">خروجی CSV صاحبان کسب‌وکار</a>
				<a class="button" href="<?php echo esc_url( $campaigns_csv_url ); ?>">خروجی CSV کمپین‌های VIP</a>
				<a class="button" href="<?php echo esc_url( $payments_csv_url ); ?>">خروجی CSV تراکنش‌های مالی</a>
				<a class="button" href="<?php echo esc_url( $tickets_csv_url ); ?>">خروجی CSV تیکت‌ها</a>
				<a class="button" href="<?php echo esc_url( $comms_csv_url ); ?>">خروجی CSV مکاتبات و تماس‌ها</a>
			</p>
		</div>

		<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:18px 0;">
			<div class="card"><h3>نرخ تبدیل سرنخ به مکان</h3><p style="font-size:24px;font-weight:700;color:#0f766e;"><?php echo esc_html( kojaqom_fa_digits( (string) $conversion_rate ) ); ?>٪</p><small><?php echo esc_html( number_format_i18n( $converted_leads ) . ' از ' . number_format_i18n( $total_leads ) . ' • ' . $range_scope ); ?></small></div>
			<div class="card"><h3>مشترکین پکیج برگزیده/VIP</h3><p style="font-size:24px;font-weight:700;"><?php echo esc_html( number_format_i18n( $vip_owners ) ); ?></p><small style="color:#64748b;">وضعیت فعلی</small></div>
			<div class="card"><h3>درآمد پرداخت‌های آنلاین تاییدشده</h3><p style="font-size:22px;font-weight:700;color:#0f766e;"><?php echo esc_html( number_format_i18n( $paid_revenue ) ); ?> <small>تومان</small></p><small style="color:#64748b;"><?php echo esc_html( $range_scope ); ?></small></div>
			<div class="card"><h3>مجموع بودجه کمپین‌ها</h3><p style="font-size:22px;font-weight:700;"><?php echo esc_html( number_format_i18n( (int) ( $camp_agg->total_budget ?? 0 ) ) ); ?> <small>تومان</small></p><small style="color:#64748b;"><?php echo esc_html( $range_scope ); ?></small></div>
			<div class="card"><h3>نرخ کلیک کمپین‌ها (CTR)</h3><p style="font-size:24px;font-weight:700;"><?php echo esc_html( kojaqom_fa_digits( (string) $ctr ) ); ?>٪</p><small><?php echo esc_html( number_format_i18n( (int) ( $camp_agg->total_clicks ?? 0 ) ) . ' کلیک / ' . number_format_i18n( (int) ( $camp_agg->total_imp ?? 0 ) ) . ' نمایش • ' . $range_scope ); ?></small></div>
			<div class="card"><h3>کل بازدید صفحات مکان</h3><p style="font-size:24px;font-weight:700;"><?php echo esc_html( number_format_i18n( (int) ( $geo_agg->views ?? 0 ) ) ); ?></p><small style="color:#64748b;"><?php echo esc_html( $alltime_scope ); ?></small></div>
			<div class="card"><h3>کل کلیک تماس و مسیریابی</h3><p style="font-size:24px;font-weight:700;"><?php echo esc_html( number_format_i18n( (int) ( $geo_agg->phones ?? 0 ) + (int) ( $geo_agg->maps ?? 0 ) ) ); ?></p><small style="color:#64748b;"><?php echo esc_html( $alltime_scope ); ?></small></div>
		</div>

		<h2>قیف فروش (توزیع سرنخ‌ها بر اساس مرحله)</h2>
		<table class="wp-list-table widefat fixed striped" style="max-width:760px;margin-bottom:24px;">
			<thead><tr><th>مرحله CRM</th><th style="width:120px;">تعداد</th><th>سهم از کل</th></tr></thead>
			<tbody>
				<?php if ( empty( $stage_rows ) ) : ?>
					<tr><td colspan="3">داده‌ای برای نمایش وجود ندارد.</td></tr>
				<?php else : foreach ( $stage_rows as $sr ) :
					$pct = $total_leads > 0 ? round( ( (int) $sr->cnt / $total_leads ) * 100 ) : 0;
					?>
					<tr>
						<td><strong><?php echo esc_html( $stage_labels[ $sr->crm_stage ] ?? $sr->crm_stage ); ?></strong></td>
						<td><?php echo esc_html( number_format_i18n( (int) $sr->cnt ) ); ?></td>
						<td>
							<div style="background:#e2e8f0;border-radius:6px;height:14px;overflow:hidden;">
								<div style="background:#0f766e;height:100%;width:<?php echo esc_attr( (string) $pct ); ?>%;"></div>
							</div>
							<small><?php echo esc_html( kojaqom_fa_digits( (string) $pct ) ); ?>٪</small>
						</td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>

		<h2>۱۰ مکان پربازدید و پربازده شهر قم</h2>
		<table class="wp-list-table widefat fixed striped">
			<thead><tr><th>نام مکان</th><th>بازدید</th><th>کلیک تماس</th><th>مسیریابی نقشه</th><th>شبکه اجتماعی</th><th>امتیاز</th><th>وضعیت</th></tr></thead>
			<tbody>
				<?php if ( empty( $top_places ) ) : ?>
					<tr><td colspan="7">هنوز آماری برای مکان‌ها ثبت نشده است.</td></tr>
				<?php else : foreach ( $top_places as $tp ) : ?>
					<tr>
						<td><a href="<?php echo esc_url( get_edit_post_link( (int) $tp->place_id ) ?: '#' ); ?>"><strong><?php echo esc_html( $tp->post_title ); ?></strong></a></td>
						<td><?php echo esc_html( number_format_i18n( (int) $tp->views_count ) ); ?></td>
						<td><?php echo esc_html( number_format_i18n( (int) $tp->phone_clicks ) ); ?></td>
						<td><?php echo esc_html( number_format_i18n( (int) $tp->map_clicks ) ); ?></td>
						<td><?php echo esc_html( number_format_i18n( (int) $tp->social_clicks ) ); ?></td>
						<td>★ <?php echo esc_html( number_format( (float) $tp->rating, 1 ) ); ?></td>
						<td><?php echo ! empty( $tp->is_promoted ) ? '<code>VIP</code>' : 'عادی'; ?></td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>

		<h2 style="margin-top:24px;">تاریخچه تراکنش‌های مالی درگاه پرداخت (۲۰ مورد اخیر)</h2>
		<table class="wp-list-table widefat fixed striped">
			<thead><tr><th style="width:55px;">#</th><th>مالک / مکان</th><th>پکیج</th><th>درگاه</th><th>مبلغ (تومان)</th><th>کد رهگیری (RefID)</th><th>شماره کارت</th><th>وضعیت</th><th>تاریخ</th></tr></thead>
			<tbody>
				<?php if ( empty( $recent_txs ) ) : ?>
					<tr><td colspan="9">هنوز تراکنش آنلاینی ثبت نشده است.</td></tr>
				<?php else : foreach ( $recent_txs as $tx ) :
					$tx_owner_name = $owner_labels[ (int) $tx->owner_id ] ?? ( 'مالک #' . (int) $tx->owner_id );
					?>
					<tr>
						<td>#<?php echo esc_html( (string) $tx->id ); ?></td>
						<td><strong><?php echo esc_html( $tx_owner_name ); ?></strong> <?php echo $tx->place_id ? '• ' . esc_html( get_the_title( (int) $tx->place_id ) ) : ''; ?></td>
						<td><?php echo esc_html( kojaqom_label( 'plan', (string) $tx->plan_type ) ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'gateway', (string) $tx->gateway ) ); ?></td>
						<td><?php echo esc_html( number_format_i18n( (int) $tx->amount_toman ) ); ?></td>
						<td dir="ltr"><?php echo esc_html( $tx->ref_id ?: '—' ); ?></td>
						<td dir="ltr"><?php echo esc_html( $tx->card_pan ?: '—' ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'payment_status', (string) $tx->status ) ); ?></td>
						<td><?php echo esc_html( kojaqom_jdate( (string) ( $tx->verified_at ?: $tx->created_at ), true ) ); ?></td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>
	</div>
	<?php
}
