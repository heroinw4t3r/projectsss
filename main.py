import asyncio
import contextlib
import csv
import hmac
import io
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional, Union

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from db import (
    check_stale_devices,
    export_events_rows,
    get_latest_device_status,
    init_db,
    insert_events,
    query_events,
    upsert_heartbeat,
)
from models import (
    DeviceStatusResponse,
    EventIn,
    EventListResponse,
    EventsResponse,
    HeartbeatIn,
    HeartbeatResponse,
)

STATIC_DIR = Path(__file__).resolve().parent / "static"

async def _heartbeat_checker_loop() -> None:

    while True:
        interval = float(os.getenv("CHECKER_INTERVAL_SEC", "5"))
        timeout = float(os.getenv("HEARTBEAT_TIMEOUT_SEC", "25"))
        await asyncio.sleep(interval)
        try:
            check_stale_devices(timeout)
        except Exception:

            pass

@asynccontextmanager
async def lifespan(app: FastAPI):

    init_db()
    checker_task = asyncio.create_task(_heartbeat_checker_loop())
    try:
        yield
    finally:
        checker_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await checker_task

app = FastAPI(title="ESP32 Alarm Monitor API", lifespan=lifespan)

app.mount(
    "/static",
    StaticFiles(directory=str(STATIC_DIR), check_dir=False),
    name="static",
)

def verify_api_key(
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
) -> None:

    expected_key = os.getenv("API_KEY", "")
    if not expected_key or not x_api_key or not hmac.compare_digest(x_api_key, expected_key):
        raise HTTPException(status_code=401, detail="Unauthorized")

@app.post("/api/v1/events", response_model=EventsResponse, dependencies=[Depends(verify_api_key)])
def post_events(payload: Union[EventIn, list[EventIn]]) -> EventsResponse:

    items = payload if isinstance(payload, list) else [payload]
    accepted, duplicates = insert_events([item.model_dump() for item in items])
    return EventsResponse(accepted=accepted, duplicates=duplicates)

@app.post(
    "/api/v1/heartbeat",
    response_model=HeartbeatResponse,
    dependencies=[Depends(verify_api_key)],
)
def post_heartbeat(payload: HeartbeatIn) -> HeartbeatResponse:

    server_ts = upsert_heartbeat(payload.model_dump())
    return HeartbeatResponse(status="ok", server_ts=server_ts)

@app.get("/api/v1/status", response_model=DeviceStatusResponse)
def get_status() -> DeviceStatusResponse:

    status = get_latest_device_status()
    return DeviceStatusResponse(**status)

@app.get("/api/v1/events", response_model=EventListResponse)
def get_events(
    type: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
) -> EventListResponse:

    items, total = query_events(event_type=type, limit=limit, offset=offset)
    return EventListResponse(items=items, total=total)

@app.get("/api/v1/events/export")
def export_events(type: Optional[str] = Query(default=None)) -> Response:

    rows = export_events_rows(event_type=type)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "event_id",
            "device_id",
            "device_ts",
            "server_ts",
            "type",
            "zone",
            "state",
            "actor",
            "details",
            "buffered",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r["event_id"],
                r["device_id"],
                r["device_ts"],
                r["server_ts"],
                r["type"],
                r["zone"] if r["zone"] is not None else "",
                r["state"],
                r["actor"] if r["actor"] is not None else "",
                r["details"] if r["details"] is not None else "",
                r["buffered"],
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="alarm_events.csv"'},
    )

@app.get("/", include_in_schema=False)
def serve_index() -> FileResponse:

    index_path = STATIC_DIR / "index.html"
    if not index_path.is_file():
        raise HTTPException(status_code=404, detail="Frontend not found")
    return FileResponse(index_path)
