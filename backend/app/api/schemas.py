"""Stateless sequence evaluation. All times are observation times, never CPU time."""

from typing import Annotated

from pydantic import BaseModel, Field, model_validator

Unit = Annotated[float, Field(ge=0, le=1)]
Point = tuple[Unit, Unit]
Box = tuple[Unit, Unit, Unit, Unit]


class Series(BaseModel):
    frames: list[Annotated[list[Point], Field(max_length=300)]] = Field(
        min_length=1, max_length=180
    )
    start: int = Field(default=50400, ge=0, lt=86400)
    interval: int = Field(default=10, ge=1, le=600)
    roi: Box = (0, 0, 1, 1)
    queue: Box | None = None
    show: Box | None = None
    quiet: (
        tuple[
            Annotated[int, Field(ge=0, lt=86400)], Annotated[int, Field(ge=0, lt=86400)]
        ]
        | None
    ) = None
    window: int = Field(default=60, ge=5, le=600)
    rise: int = Field(default=10, ge=1, le=300)
    minimum: int = Field(default=8, ge=2, le=300)
    dwell: int = Field(default=180, ge=10, le=3600)
    radius: float = Field(default=0.34, ge=0.05, le=0.7)
    cooldown: int = Field(default=300, ge=0, le=3600)

    @model_validator(mode="after")
    def check(self):
        for b in [self.roi, self.queue, self.show]:
            if b and (b[0] >= b[2] or b[1] >= b[3]):
                raise ValueError("所选区域过小")
        if self.quiet and self.quiet[0] == self.quiet[1]:
            raise ValueError("活动起止时间不能相同")
        return self
