from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import Comment, Paper, User
from app.schemas import CommentCreate, CommentOut

router = APIRouter(tags=["comments"])


def _serialize(c: Comment, author: User | None, requester_id: str) -> CommentOut:
    is_own = c.user_id == requester_id
    if c.is_deleted:
        body, name = "[deleted]", None
    else:
        body = c.body
        # Anonymous hides the name from peers, but the author still sees "Anonymous (you)".
        if c.is_anonymous:
            name = "Anonymous (you)" if is_own else None
        else:
            name = author.name if author else None
    return CommentOut(
        id=c.id,
        parent_comment_id=c.parent_comment_id,
        body=body,
        is_anonymous=c.is_anonymous,
        is_deleted=c.is_deleted,
        author_name=name,
        is_own=is_own,
        created_at=c.created_at,
        replies=[],
    )


@router.get("/papers/{paper_id}/comments", response_model=list[CommentOut])
def list_comments(
    paper_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Return top-level comments with one level of nested replies."""
    rows = (
        db.query(Comment, User)
        .join(User, User.id == Comment.user_id)
        .filter(Comment.paper_id == paper_id)
        .order_by(Comment.created_at.asc())
        .all()
    )

    tops: dict[str, CommentOut] = {}
    replies: list[tuple[str, CommentOut]] = []
    for c, author in rows:
        node = _serialize(c, author, user.id)
        if c.parent_comment_id is None:
            tops[c.id] = node
        else:
            replies.append((c.parent_comment_id, node))

    for parent_id, node in replies:
        if parent_id in tops:
            tops[parent_id].replies.append(node)

    return list(tops.values())


@router.post("/papers/{paper_id}/comments", response_model=CommentOut)
def create_comment(
    paper_id: str,
    payload: CommentCreate,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if db.get(Paper, paper_id) is None:
        raise HTTPException(404, "Paper not found")

    # Enforce the 2-level cap: a reply's parent must be top-level.
    if payload.parent_comment_id:
        parent = db.get(Comment, payload.parent_comment_id)
        if parent is None or parent.paper_id != paper_id:
            raise HTTPException(400, "Invalid parent comment")
        if parent.parent_comment_id is not None:
            raise HTTPException(400, "Replies can only be one level deep")

    comment = Comment(
        paper_id=paper_id,
        parent_comment_id=payload.parent_comment_id,
        user_id=user.id,
        is_anonymous=payload.is_anonymous,
        body=payload.body,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return _serialize(comment, user, user.id)


@router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(
    comment_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Soft-delete. Author can delete own; admins can delete any."""
    comment = db.get(Comment, comment_id)
    if comment is None or comment.is_deleted:
        raise HTTPException(404, "Comment not found")
    if comment.user_id != user.id and not user.is_admin:
        raise HTTPException(403, "Not allowed")

    comment.is_deleted = True
    comment.deleted_at = datetime.now(timezone.utc)
    db.commit()
