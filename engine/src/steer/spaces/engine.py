class SpacesEngine:
    def __init__(self, app):
        self.app = app


def build(app):
    return SpacesEngine(app)
