from pydantic import SecretStr
from pydantic_settings import SettingsConfigDict

from steer.config import SteerBaseSettings


class InboundSettings(SteerBaseSettings):
    model_config = SettingsConfigDict(env_prefix="STEER_", env_file=".env", extra="ignore")
    inbound_domain: str = ""
    inbound_relay_secret: SecretStr = SecretStr("")


MAX_RAW_BYTES = 8 * 1024 * 1024
MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024
MAX_ATTACHMENTS = 10
MAX_PARTS = 100
MAX_TEXT_CHARS = 60000
