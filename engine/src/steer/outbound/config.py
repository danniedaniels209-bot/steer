from pydantic_settings import SettingsConfigDict

from steer.config import SteerBaseSettings


class OutboundSettings(SteerBaseSettings):
    model_config = SettingsConfigDict(env_prefix="STEER_", env_file=".env", extra="ignore")
    outbound_smtp_hosts: str = "smtp.gmail.com,smtp.office365.com,smtp.mail.yahoo.com,smtp.sendgrid.net,smtp-relay.brevo.com"
