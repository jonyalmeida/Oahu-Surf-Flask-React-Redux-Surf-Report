"""Oahu Surf API: accounts, favorite spots and a cached marine forecast."""

import os

from flask import Flask, jsonify, request
from flask_login import LoginManager
from werkzeug.exceptions import HTTPException

from .forecast import ForecastService
from .models import User, db
from .routes import api


def create_app(config=None):
    app = Flask(__name__)
    app.config.from_mapping(
        SECRET_KEY=os.environ.get("SECRET_KEY"),
        SQLALCHEMY_DATABASE_URI=os.environ.get("DATABASE_URL"),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "1") == "1",
        MAX_CONTENT_LENGTH=16 * 1024,
    )
    app.config.update(config or {})
    for key in ("SECRET_KEY", "SQLALCHEMY_DATABASE_URI"):
        if not app.config.get(key):
            raise RuntimeError(f"{key} is not set. See .env.example.")

    db.init_app(app)
    app.extensions["forecast"] = ForecastService()

    login = LoginManager(app)

    @login.user_loader
    def load_user(user_id):
        return db.session.get(User, int(user_id))

    @login.unauthorized_handler
    def unauthorized():
        return jsonify(error="Sign in first."), 401

    @app.before_request
    def require_json_for_writes():
        # Browsers can't send application/json cross-site without a CORS preflight,
        # which this API never approves. With SameSite cookies, that blocks CSRF.
        if request.method in {"POST", "PUT", "DELETE"} and not request.is_json:
            return jsonify(error="Send JSON."), 415

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.description), error.code

    app.register_blueprint(api, url_prefix="/api")
    with app.app_context():
        db.create_all()
    return app
