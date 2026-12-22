import re

from flask import Blueprint, abort, current_app, jsonify, request
from flask_login import current_user, login_required, login_user, logout_user
from sqlalchemy.exc import IntegrityError

from .forecast import SPOT_IDS, ForecastUnavailable
from .models import Favorite, User, db

api = Blueprint("api", __name__)
USERNAME = re.compile(r"[a-z0-9_]{3,40}")


def credentials():
    body = request.get_json()
    if not isinstance(body, dict):
        abort(400, "Send a username and password.")
    username, password = body.get("username"), body.get("password")
    if not isinstance(username, str) or not isinstance(password, str):
        abort(400, "Send a username and password.")
    return username.strip().lower(), password


@api.get("/health")
def health():
    return {"status": "ok"}


@api.get("/forecast")
def forecast():
    try:
        return jsonify(current_app.extensions["forecast"].all())
    except ForecastUnavailable:
        abort(503, "The forecast is unavailable right now. Try again in a minute.")


@api.get("/me")
def me():
    return jsonify(current_user.to_dict() if current_user.is_authenticated else None)


@api.post("/signup")
def signup():
    username, password = credentials()
    if not USERNAME.fullmatch(username):
        abort(400, "Usernames are 3 to 40 letters, numbers or underscores.")
    if not 10 <= len(password) <= 200:
        abort(400, "Use a password of 10 to 200 characters.")
    user = User(username=username)
    user.set_password(password)
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        abort(409, "That username is taken.")
    login_user(user)
    return jsonify(user.to_dict()), 201


@api.post("/login")
def login():
    username, password = credentials()
    user = User.query.filter_by(username=username).first()
    if user is None or not user.check_password(password):
        abort(401, "Wrong username or password.")
    login_user(user)
    return jsonify(user.to_dict())


@api.post("/logout")
def logout():
    logout_user()
    return "", 204


@api.route("/favorites/<spot_id>", methods=["PUT", "DELETE"])
@login_required
def favorite(spot_id):
    if spot_id not in SPOT_IDS:
        abort(404, "Unknown surf spot.")
    existing = db.session.get(Favorite, (current_user.id, spot_id))
    if request.method == "PUT" and existing is None:
        db.session.add(Favorite(user_id=current_user.id, spot_id=spot_id))
    elif request.method == "DELETE" and existing is not None:
        db.session.delete(existing)
    db.session.commit()
    db.session.refresh(current_user)
    return jsonify(current_user.to_dict())
