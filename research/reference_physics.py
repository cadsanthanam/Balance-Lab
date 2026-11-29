"""Independent SI rigid pendulum oracle (BL01)."""
from dataclasses import dataclass
import math
import numpy as np

@dataclass(frozen=True)
class Plant:
    mp: float
    h: float
    def __post_init__(self):
        if not (0 <= self.mp <= .8 and .3 <= self.h <= .6):
            raise ValueError('plant outside domain')
    @property
    def I(self): return .6**2/3 + self.mp*self.h**2
    @property
    def G(self): return 9.81*(.3+self.mp*self.h)
    @property
    def b(self): return .08
    def rhs(self, t, x, u=0., d=0.):
        theta, omega = x
        return np.array([omega,(self.G*math.sin(theta)-self.b*omega+u+d)/self.I])
    def linear(self):
        return np.array([[0.,1.],[self.G/self.I,-self.b/self.I]]),np.array([[0.],[1/self.I]])
    def energy(self,x): return self.I*x[1]**2/2+self.G*math.cos(x[0])

def disturbance(tick, amplitude):
    if not isinstance(tick,int) or not 0 <= tick <= 8_000_000 or not -5 <= amplitude <= 5:
        raise ValueError('invalid disturbance input')
    return amplitude if 2_500_000 <= tick < 2_750_000 else 0.
