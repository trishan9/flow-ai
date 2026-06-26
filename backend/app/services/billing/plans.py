from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Plan:
    id: str
    name: str
    npr: int       # monthly price in NPR (whole rupees)
    usd: int       # monthly price in USD (whole dollars)
    seats: int     # max workspace members
    projects: int  # max projects
    credits: int   # AI credits included per month
    storage_mb: int = 0   # total workspace file storage
    max_file_mb: int = 0  # largest single upload
    features: list[str] = field(default_factory=list)   # human-readable perks
    caps: list[str] = field(default_factory=list)        # capability flags (see CAPABILITIES)

    def amount_for(self, currency: str) -> float:
        return float(self.npr if currency == "NPR" else self.usd)

    def has_cap(self, cap: str) -> bool:
        return cap in self.caps


# Capability flags gate premium features. `files_sync` (Google Drive syncing in
# the Files space) is Pro+ so the Free plan is nudged to upgrade.
CAPABILITIES = ["files_sync", "github", "sso", "priority_support"]

# Reduced ("small") limits so plan enforcement is easy to exercise in dev.
PLANS: dict[str, Plan] = {
    "free": Plan(
        id="free", name="Free", npr=0, usd=0, seats=2, projects=1, credits=200,
        storage_mb=100, max_file_mb=5,
        features=["2 seats", "1 project", "200 AI credits / mo", "100 MB storage · 5 MB / file", "Core workspace"],
        caps=[],
    ),
    "pro": Plan(
        id="pro", name="Pro", npr=2800, usd=20, seats=5, projects=10, credits=2000,
        storage_mb=2048, max_file_mb=50,
        features=["5 seats", "10 projects", "2,000 AI credits / mo", "2 GB storage · 50 MB / file", "Files syncing (Drive)",
                  "GitHub integration", "Priority support"],
        caps=["files_sync", "github", "priority_support"],
    ),
    "business": Plan(
        id="business", name="Business", npr=7500, usd=50, seats=20, projects=50, credits=10000,
        storage_mb=20480, max_file_mb=200,
        features=["20 seats", "50 projects", "10,000 AI credits / mo", "20 GB storage · 200 MB / file", "Files syncing (Drive)",
                  "SSO & audit log", "Dedicated support"],
        caps=["files_sync", "github", "sso", "priority_support"],
    ),
}

# One-off AI credit top-up packs. Purchased credits persist across months and are
# consumed only after the monthly plan allowance runs out.
@dataclass(frozen=True)
class CreditPack:
    id: str
    credits: int
    usd: int
    npr: int

    def amount_for(self, currency: str) -> float:
        return float(self.npr if currency == "NPR" else self.usd)


CREDIT_PACKS: dict[str, CreditPack] = {
    "small": CreditPack(id="small", credits=2000, usd=5, npr=700),
    "medium": CreditPack(id="medium", credits=5000, usd=10, npr=1400),
    "large": CreditPack(id="large", credits=20000, usd=35, npr=4900),
}

# Pay-as-you-go: price charged per 1,000 overage credits, settled to the linked
# card when overage is billed.
OVERAGE_USD_PER_1K = 3.0
OVERAGE_NPR_PER_1K = 400.0

# Providers that settle in each currency.
PROVIDER_CURRENCY: dict[str, str] = {
    "esewa": "NPR",
    "khalti": "NPR",
    "stripe": "USD",
    "lemonsqueezy": "USD",
}


def get_plan(plan_id: str) -> Plan | None:
    return PLANS.get(plan_id)


def get_credit_pack(pack_id: str) -> CreditPack | None:
    return CREDIT_PACKS.get(pack_id)


def currency_for_provider(provider: str) -> str | None:
    return PROVIDER_CURRENCY.get(provider)


def overage_rate_per_1k(currency: str) -> float:
    return OVERAGE_NPR_PER_1K if currency == "NPR" else OVERAGE_USD_PER_1K
