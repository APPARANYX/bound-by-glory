// canvas_ext.cpp: a Canvas 2D (canvas_ity) for the BRAID bundle in QuickJS.
#pragma once
#include <vector>
struct JSContext;
void BraidCanvasInstall(JSContext* ctx);
void BraidCanvasImage(const char* name, int w, int h, const unsigned char* rgba);
void BraidCanvasReset();
const std::vector<unsigned char>& BraidCanvasPainted(int* w, int* h);
