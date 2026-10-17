"""همه مدل‌ها - برای register شدن در Base.metadata."""
from app.models.base import Base, TimestampMixin  # noqa: F401
from app.models.user import (  # noqa: F401
    AccountStatus,
    Institute,
    OperatorProfile,
    User,
    UserRole,
)
from app.models.services import ServiceItem, ServiceType  # noqa: F401
from app.models.documents import OperatorDocument  # noqa: F401
from app.models.institute import InstituteContract, InstituteInvite, OperatorAttendance  # noqa: F401
from app.models.order import (  # noqa: F401
    Order,
    OrderReject,
    OrderStatus,
    OrderStatusLog,
)
from app.models.chat import Conversation, Message  # noqa: F401
from app.models.payment import (  # noqa: F401
    Invoice,
    InvoiceItem,
    PaymentReceipt,
    Settlement,
    Transaction,
    WalletCharge,
)
from app.models.support import (  # noqa: F401
    Complaint,
    ComplaintItemVerdict,
    ComplaintStatus,
    Dispute,
    SupportConversation,
    SupportMessage,
    SupportRequest,
    SupportRequestMessage,
)
from app.models.settings import SystemSetting  # noqa: F401
from app.models.deposit_cards import DepositCard  # noqa: F401
from app.models.content import Announcement, BlogCategory, BlogPost  # noqa: F401
from app.models.vault import VaultItem  # noqa: F401
from app.models.push_subscription import BrowserPushSubscription  # noqa: F401
