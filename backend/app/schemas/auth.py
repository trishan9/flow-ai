from __future__ import annotations

from pydantic import BaseModel, EmailStr, field_validator

from app.schemas.user import UserResponse


class SignupRequest(BaseModel):
    email: EmailStr
    password: str
    name: str

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("password must be at least 8 characters")
        return v

    @field_validator("name")
    @classmethod
    def name_min_length(cls, v: str) -> str:
        if len(v) < 1:
            raise ValueError("name must not be empty")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class VerifyResetOtpRequest(BaseModel):
    email: EmailStr
    otp: str

    @field_validator("otp")
    @classmethod
    def otp_length(cls, v: str) -> str:
        if len(v) != 6:
            raise ValueError("OTP must be exactly 6 characters")
        return v


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("new_password must be at least 8 characters")
        return v


class ChangePasswordRequest(BaseModel):
    """Signed-in password change - proves ownership with the current password."""

    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("new_password must be at least 8 characters")
        return v


class VerifyEmailRequest(BaseModel):
    token: str


class TokenResponse(BaseModel):
    reset_token: str


class AuthResponse(BaseModel):
    user: UserResponse
    message: str
