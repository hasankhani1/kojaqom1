<?php
/**
 * User reviews with star ratings and official Business Owner replies.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Close reviews on places that are display-blocked, violation-blocked, or temporarily hidden.
 */
add_filter(
	'comments_open',
	static function ( bool $open, $post_id ): bool {
		$pid = (int) $post_id;
		if ( $open && $pid > 0 && 'kojaqom_place' === get_post_type( $pid ) && function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $pid ) ) {
			return false;
		}
		return $open;
	},
	20,
	2
);

/**
 * Reject direct POST submissions to wp-comments-post.php for unavailable places.
 */
add_filter(
	'preprocess_comment',
	static function ( array $commentdata ): array {
		$pid = isset( $commentdata['comment_post_ID'] ) ? absint( $commentdata['comment_post_ID'] ) : 0;
		if ( $pid > 0 && 'kojaqom_place' === get_post_type( $pid ) && function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $pid ) ) {
			if ( function_exists( 'wp_die' ) ) {
				wp_die( 'امکان ثبت دیدگاه برای این کسب‌وکار در حال حاضر وجود ندارد.', 'محدودیت ثبت دیدگاه', array( 'response' => 403 ) );
			}
		}
		return $commentdata;
	},
	5
);

/**
 * Save review rating meta when a comment is posted on `kojaqom_place`.
 */
add_action(
	'comment_post',
	static function ( int $comment_id, $approved ): void {
		$comment = get_comment( $comment_id );
		if ( ! $comment || 'kojaqom_place' !== get_post_type( (int) $comment->comment_post_ID ) ) {
			return;
		}

		$rating = isset( $_POST['kojaqom_rating'] ) ? absint( $_POST['kojaqom_rating'] ) : 5;
		$rating = max( 1, min( 5, $rating ) );
		update_comment_meta( $comment_id, '_kojaqom_rating', $rating );

		if ( 1 === (int) $approved ) {
			kojaqom_recalculate_place_rating( (int) $comment->comment_post_ID );
		}
	},
	10,
	2
);

/**
 * Recalculate place rating whenever a review comment is approved, unapproved, trashed, or spammed.
 */
add_action(
	'transition_comment_status',
	static function ( string $new_status, string $old_status, $comment ): void {
		if ( ! $comment || $new_status === $old_status ) {
			return;
		}
		$post_id = (int) $comment->comment_post_ID;
		if ( 'kojaqom_place' === get_post_type( $post_id ) ) {
			kojaqom_recalculate_place_rating( $post_id );
		}
	},
	10,
	3
);

/**
 * Recalculate place rating when a review comment is permanently deleted.
 */
add_action(
	'deleted_comment',
	static function ( int $comment_id, $comment = null ): void {
		if ( ! $comment || empty( $comment->comment_post_ID ) ) {
			return;
		}
		$post_id = (int) $comment->comment_post_ID;
		if ( 'kojaqom_place' === get_post_type( $post_id ) ) {
			kojaqom_recalculate_place_rating( $post_id );
		}
	},
	10,
	2
);

/**
 * Recalculate average place rating from approved reviews and sync to geo table.
 */
function kojaqom_recalculate_place_rating( int $place_id ): float {
	$comments = get_comments(
		array(
			'post_id' => $place_id,
			'status'  => 'approve',
		)
	);

	if ( empty( $comments ) ) {
		update_post_meta( $place_id, '_kojaqom_rating', 0 );
		kojaqom_sync_place_geo_row( $place_id );
		return 0.0;
	}

	$sum   = 0;
	$count = 0;
	foreach ( $comments as $c ) {
		$r = (int) get_comment_meta( (int) $c->comment_ID, '_kojaqom_rating', true );
		if ( $r >= 1 && $r <= 5 ) {
			$sum += $r;
			++$count;
		}
	}

	$avg = $count > 0 ? round( $sum / $count, 1 ) : 0.0;
	update_post_meta( $place_id, '_kojaqom_rating', $avg );
	kojaqom_sync_place_geo_row( $place_id );

	return $avg;
}

/**
 * Save an official owner/admin reply to a review comment.
 */
function kojaqom_save_owner_reply( int $comment_id, string $reply_text, string $author_label, string $by_role = 'owner' ): bool {
	$comment = get_comment( $comment_id );
	if ( ! $comment ) {
		return false;
	}

	$clean_reply = sanitize_textarea_field( $reply_text );
	if ( '' === trim( $clean_reply ) ) {
		return false;
	}

	update_comment_meta( $comment_id, '_kojaqom_owner_reply', $clean_reply );
	update_comment_meta( $comment_id, '_kojaqom_owner_reply_author', sanitize_text_field( $author_label ) );
	update_comment_meta( $comment_id, '_kojaqom_owner_reply_by', in_array( $by_role, array( 'owner', 'admin' ), true ) ? $by_role : 'owner' );
	update_comment_meta( $comment_id, '_kojaqom_owner_reply_date', current_time( 'mysql' ) );

	return true;
}

/**
 * Render reviews list for a Place single template.
 */
function kojaqom_render_place_reviews( int $place_id ): void {
	$comments = get_comments(
		array(
			'post_id' => $place_id,
			'status'  => 'approve',
			'orderby' => 'comment_date',
			'order'   => 'DESC',
		)
	);

	if ( empty( $comments ) ) {
		echo '<p class="kq-muted">هنوز دیدگاهی برای این مکان ثبت نشده است. اولین نفر باشید!</p>';
		return;
	}

	echo '<div class="kq-reviews-list">';
	foreach ( $comments as $c ) {
		$rating       = (int) get_comment_meta( (int) $c->comment_ID, '_kojaqom_rating', true ) ?: 5;
		$owner_reply  = (string) get_comment_meta( (int) $c->comment_ID, '_kojaqom_owner_reply', true );
		$reply_author = (string) get_comment_meta( (int) $c->comment_ID, '_kojaqom_owner_reply_author', true );
		$reply_by     = (string) get_comment_meta( (int) $c->comment_ID, '_kojaqom_owner_reply_by', true );
		$reply_date   = (string) get_comment_meta( (int) $c->comment_ID, '_kojaqom_owner_reply_date', true );
		$reply_badge  = 'admin' === $reply_by ? 'پاسخ توسط مدیریت کجاقم' : 'پاسخ توسط مالک کسب‌وکار';
		?>
		<article class="kq-review-card">
			<div class="kq-review-head">
				<strong><?php echo esc_html( $c->comment_author ); ?></strong>
				<span class="kq-stars" aria-label="<?php echo esc_attr( $rating . ' از 5' ); ?>">
					<?php echo esc_html( str_repeat( '★', $rating ) . str_repeat( '☆', 5 - $rating ) ); ?>
				</span>
			</div>
			<p class="kq-review-body"><?php echo esc_html( $c->comment_content ); ?></p>
			<div class="kq-review-date"><?php echo esc_html( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $c->comment_date, false, true ) : mysql2date( 'Y/m/d', $c->comment_date ) ); ?></div>

			<?php if ( '' !== trim( $owner_reply ) ) : ?>
				<div class="kq-owner-reply">
					<div class="kq-owner-reply-badge"><?php echo esc_html( $reply_badge ); ?></div>
					<p><?php echo esc_html( $owner_reply ); ?></p>
					<?php if ( $reply_author || $reply_date ) : ?>
						<?php $formatted_reply_date = $reply_date ? ( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( $reply_date, false, true ) : mysql2date( 'Y/m/d', $reply_date ) ) : ''; ?>
						<small class="kq-muted">
							<?php echo esc_html( trim( $reply_author . ( $formatted_reply_date ? ' — ' . $formatted_reply_date : '' ) ) ); ?>
						</small>
					<?php endif; ?>
				</div>
			<?php endif; ?>
		</article>
		<?php
	}
	echo '</div>';
}
