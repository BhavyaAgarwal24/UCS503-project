.PHONY: install dev dev-web api build test check docs

install:
	npm --prefix code/web install
	npm --prefix api install

dev:
	@echo Run make api and make dev-web in separate terminals.

dev-web:
	npm --prefix code/web run dev

api:
	npm --prefix api run dev

build:
	npm --prefix code/web run build

test:
	npm --prefix code/web run test:all

check: build

docs:
	mkdocs serve
