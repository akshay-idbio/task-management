from datetime import datetime
from pydantic import BaseModel, EmailStr, Field


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    title: str = "Employee"
    reports_to: str | None = None
    is_admin: bool = False


class ReportsToUpdate(BaseModel):
    reports_to: str | None


class TaskCreate(BaseModel):
    title: str
    description: str = ""
    assigned_to: str
    deadline: datetime | None = None
    priority: str = Field(default="medium", pattern="^(low|medium|high|critical)$")


class TaskReject(BaseModel):
    reason: str = Field(min_length=3)


class TaskStatusUpdate(BaseModel):
    status: str = Field(pattern="^(in_progress|done|blocked)$")


class DailyUpdateCreate(BaseModel):
    task_id: str
    completed_today: str = ""
    currently_working_on: str = ""
    next_action: str = ""
    blockers: str = ""
    hours_spent: float = Field(default=0, ge=0, le=24)
    progress_percent: int = Field(default=0, ge=0, le=100)
    date: str | None = None
