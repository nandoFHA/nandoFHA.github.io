import os
import re
from contextlib import asynccontextmanager
from urllib.request import Request, urlopen
from uuid import UUID, uuid4
from xml.etree import ElementTree as ET

import psycopg
from defusedxml.ElementTree import fromstring
from defusedxml.common import DefusedXmlException
from fastapi import Body, FastAPI, HTTPException, Response
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

DSN = os.environ["DATABASE_URL"]
SOAP = "{http://schemas.xmlsoap.org/soap/envelope/}"
ET.register_namespace("soap", SOAP[1:-1])


@asynccontextmanager
async def lifespan(app):
    with psycopg.connect(DSN) as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS tiss_batches (
                id uuid PRIMARY KEY,
                guides jsonb NOT NULL,
                history jsonb NOT NULL DEFAULT '[]'
            )
        """)
    yield


app = FastAPI(title="Conferência TISS demonstrativa", lifespan=lifespan)


def parse(xml):
    try:
        return fromstring(xml, forbid_dtd=True)
    except (ET.ParseError, DefusedXmlException, ValueError) as exc:
        raise HTTPException(422, "XML inválido.") from exc


def envelope(payload):
    root = ET.Element(SOAP + "Envelope")
    ET.SubElement(root, SOAP + "Body").append(payload)
    ET.indent(root)
    return ET.tostring(root, encoding="unicode")


@app.post("/operadora")
async def operator(xml: bytes = Body(media_type="text/xml")):
    batch = parse(xml).find(SOAP + "Body/lote")
    if batch is None or not len(batch):
        raise HTTPException(422, "Lote ausente.")
    result = ET.Element("retorno")
    for guide in batch:
        status = "accepted" if guide.get("codigo") == "DEMO01" else "rejected"
        ET.SubElement(result, "guia", numero=guide.get("numero", ""), status=status)
    return Response(envelope(result), media_type="text/xml")


def transmit(batch):
    sent = envelope(batch)
    request = Request("http://127.0.0.1:8000/operadora", data=sent.encode(),
                      headers={"Content-Type": "text/xml", "SOAPAction": '"conferirLote"'})
    try:
        with urlopen(request, timeout=3) as response:
            received = response.read().decode()
    except OSError as exc:
        raise HTTPException(502, "Operadora indisponível. Tente novamente.") from exc
    outcomes = {g.get("numero"): g.get("status")
                for g in parse(received).findall(SOAP + "Body/retorno/guia")}
    if set(outcomes) != {g.get("numero") for g in batch} or not all(
        status in ("accepted", "rejected") for status in outcomes.values()
    ):
        raise HTTPException(502, "Resposta incompleta da operadora.")
    return sent, received, outcomes


@app.post("/tiss/new")
def create():
    batch_id = uuid4()
    guides = [{"numero": str(i), "valor": value, "codigo": code, "status": "pending"}
              for i, value, code in [(101, "120", "DEMO01"), (102, "0", "DEMO01"),
                                     (103, "90", "DEMO99"), (104, "150", "DEMO01")]]
    with psycopg.connect(DSN) as db:
        db.execute("INSERT INTO tiss_batches(id, guides) VALUES (%s, %s)", (batch_id, Jsonb(guides)))
    return {"id": batch_id, "guides": guides, "history": []}


@app.get("/tiss/{batch_id}")
def fetch_batch(batch_id: UUID):
    with psycopg.connect(DSN) as db:
        row = db.execute("SELECT guides, history FROM tiss_batches WHERE id=%s", (batch_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Lote inexistente.")
    return {"id": batch_id, "guides": row[0], "history": row[1]}


class Submission(BaseModel):
    revision: int = Field(ge=0, lt=30)
    xml: str = Field(max_length=4096)


@app.post("/tiss/{batch_id}")
def submit(batch_id: UUID, body: Submission):
    batch = parse(body.xml)
    if batch.tag != "lote" or not 1 <= len(batch) <= 4:
        raise HTTPException(422, "Lote inválido.")
    with psycopg.connect(DSN) as db:
        row = db.execute("SELECT guides, history FROM tiss_batches WHERE id=%s FOR UPDATE",
                         (batch_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Lote inexistente.")
        guides, history = row
        if len(history) != body.revision:
            raise HTTPException(409, "Tentativa já processada.")
        eligible = {g["numero"]: g for g in guides if g["status"] != "accepted"}
        valid = ET.Element("lote")
        results = {}
        if not history and len(batch) != len(guides):
            raise HTTPException(422, "Primeiro envio incompleto.")
        for node in batch:
            number = node.get("numero")
            guide = eligible.pop(number, None)
            value, code = node.get("valor", ""), node.get("codigo", "")
            if (guide is None or node.tag != "guia" or len(node)
                    or not re.fullmatch(r"[0-9]{0,5}", value) or code not in ("DEMO01", "DEMO99")):
                raise HTTPException(422, "Guia inválida, repetida ou já aceita.")
            if history and (value, code) == (guide["valor"], guide["codigo"]):
                raise HTTPException(422, "Corrija a guia antes de reenviar.")
            guide.update(valor=value, codigo=code)
            if int(value or 0) == 0:
                results[number] = "invalid"
            else:
                ET.SubElement(valid, "guia", numero=number, valor=value, codigo=code)
        sent = received = ""
        if len(valid):
            sent, received, outcomes = transmit(valid)
            results.update(outcomes)
        for guide in guides:
            if guide["numero"] in results:
                guide["status"] = results[guide["numero"]]
        history.insert(0, {"sent": sent, "received": received, "results": results})
        db.execute("UPDATE tiss_batches SET guides=%s, history=%s WHERE id=%s",
                   (Jsonb(guides), Jsonb(history), batch_id))
    return {"id": batch_id, "guides": guides, "history": history}
