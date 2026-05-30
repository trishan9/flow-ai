from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import OAuthAccount, PasswordResetToken, User


class UserRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_by_id(self, user_id: uuid.UUID) -> User | None:
        return await self.session.get(User, user_id)

    async def get_by_email(self, email: str) -> User | None:
        result = await self.session.execute(
            select(User).where(User.email == email)
        )
        return result.scalar_one_or_none()

    async def get_by_verification_token(self, token_hash: str) -> User | None:
        result = await self.session.execute(
            select(User).where(User.verification_token == token_hash)
        )
        return result.scalar_one_or_none()

    async def get_oauth_account(
        self, provider: str, provider_user_id: str
    ) -> OAuthAccount | None:
        result = await self.session.execute(
            select(OAuthAccount).where(
                OAuthAccount.provider == provider,
                OAuthAccount.provider_user_id == provider_user_id,
            )
        )
        return result.scalar_one_or_none()

    async def get_oauth_account_by_user(
        self, user_id: uuid.UUID, provider: str
    ) -> OAuthAccount | None:
        result = await self.session.execute(
            select(OAuthAccount).where(
                OAuthAccount.user_id == user_id,
                OAuthAccount.provider == provider,
            )
        )
        return result.scalar_one_or_none()

    async def update_oauth_token(
        self, account: OAuthAccount, access_token: str | None
    ) -> OAuthAccount:
        account.access_token = access_token
        await self.session.flush()
        await self.session.refresh(account)
        return account

    async def create_user(
        self,
        email: str,
        name: str | None,
        password_hash: str | None,
        is_verified: bool = False,
    ) -> User:
        user = User(
            email=email,
            name=name,
            password_hash=password_hash,
            is_verified=is_verified,
        )
        self.session.add(user)
        await self.session.flush()
        await self.session.refresh(user)
        return user

    async def update_user(self, user: User, **kwargs) -> User:
        for key, value in kwargs.items():
            setattr(user, key, value)
        await self.session.flush()
        await self.session.refresh(user)
        return user

    async def link_oauth_account(
        self,
        user_id: uuid.UUID,
        provider: str,
        provider_user_id: str,
        access_token: str | None,
    ) -> OAuthAccount:
        account = OAuthAccount(
            user_id=user_id,
            provider=provider,
            provider_user_id=provider_user_id,
            access_token=access_token,
        )
        self.session.add(account)
        await self.session.flush()
        await self.session.refresh(account)
        return account

    async def create_reset_token(
        self,
        user_id: uuid.UUID,
        token_hash: str,
        otp_hash: str,
        expires_at: datetime,
    ) -> PasswordResetToken:
        token = PasswordResetToken(
            user_id=user_id,
            token_hash=token_hash,
            otp_hash=otp_hash,
            expires_at=expires_at,
        )
        self.session.add(token)
        await self.session.flush()
        await self.session.refresh(token)
        return token

    async def get_valid_reset_token(self, token_hash: str) -> PasswordResetToken | None:
        """Return an unexpired, unused reset token matching the given hash."""
        from datetime import timezone
        now = datetime.now(timezone.utc)
        result = await self.session.execute(
            select(PasswordResetToken).where(
                PasswordResetToken.token_hash == token_hash,
                PasswordResetToken.is_used.is_(False),
                PasswordResetToken.expires_at > now,
            )
        )
        return result.scalar_one_or_none()

    async def get_valid_reset_token_by_email_and_otp(
        self, email: str, otp_hash: str
    ) -> PasswordResetToken | None:
        """Return a valid reset token whose owner has the given email and whose otp_hash matches."""
        from datetime import timezone
        now = datetime.now(timezone.utc)
        result = await self.session.execute(
            select(PasswordResetToken)
            .join(User, PasswordResetToken.user_id == User.id)
            .where(
                User.email == email,
                PasswordResetToken.otp_hash == otp_hash,
                PasswordResetToken.is_used.is_(False),
                PasswordResetToken.expires_at > now,
            )
        )
        return result.scalar_one_or_none()

    async def mark_reset_token_used(self, token: PasswordResetToken) -> None:
        token.is_used = True
        await self.session.flush()

    async def invalidate_user_reset_tokens(self, user_id: uuid.UUID) -> None:
        """Mark all existing reset tokens for this user as used."""
        await self.session.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user_id,
                PasswordResetToken.is_used.is_(False),
            )
            .values(is_used=True)
        )
