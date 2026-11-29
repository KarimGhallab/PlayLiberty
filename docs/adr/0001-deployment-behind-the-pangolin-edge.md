# Deployment behind the Pangolin edge

Production is private, behind the Pangolin authenticating edge. The origin never publishes a host port and attaches to the shared `pangolin_frontend` network declared `external`, running as a `systemd --user` Quadlet unit. The concrete container rules live in the deployment guideline.

Pangolin supplies the authentication the service would otherwise build. An unauthenticated port would put a personal media service and its YouTube dependency on the network. The host is prepared by the build command, not by a deploy command; installing and starting the unit remains the operator's job.
