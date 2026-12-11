from typing import Optional
from pydantic import BaseModel, Field

class EventIn(BaseModel):
    event_id: str
    device_id: str = "esp32-alarm-01"
    device_ts: int = 0
    type: str
    zone: Optional[str] = None
    state: str
    actor: Optional[str] = None
    details: Optional[str] = None
    buffered: bool = False

class EventsResponse(BaseModel):
    accepted: int
    duplicates: int

class ZonesStatus(BaseModel):
    door: bool = False
    window: bool = False
    pir: bool = False
    panic: bool = False

class FaultsStatus(BaseModel):
    net: bool = False
    tamper: bool = False

class HeartbeatIn(BaseModel):
    device_id: str = "esp32-alarm-01"
    state: str
    fault_net: bool = False
    fault_tamper: bool = False
    zones: ZonesStatus = Field(default_factory=ZonesStatus)
    buffer_size: int = 0

class HeartbeatResponse(BaseModel):
    status: str
    server_ts: str

class DeviceStatusResponse(BaseModel):
    device_id: Optional[str]
    online: bool
    state: str
    faults: FaultsStatus
    zones: ZonesStatus
    buffer_size: int
    last_heartbeat_ts: float
    updated_at: Optional[str]

class EventItem(BaseModel):
    id: int
    event_id: str
    device_id: str
    device_ts: int
    server_ts: str
    type: str
    zone: Optional[str]
    state: str
    actor: Optional[str]
    details: Optional[str]
    buffered: bool

class EventListResponse(BaseModel):
    items: list[EventItem]
    total: int
