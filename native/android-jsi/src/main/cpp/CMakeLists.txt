cmake_minimum_required(VERSION 3.13)
project(watermelondb-jsi C CXX)

# NOTE: This may need to be bumped sometimes to force CMake caches to clear
set(WMELON_JSI_BUMP 5)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# -------------------------------------------------
# Dependency paths (passed in from build.gradle, resolved with Node module resolution)

if(NOT WMELON_SQLITE_DIR OR NOT WMELON_SIMDJSON_DIR)
        message(FATAL_ERROR "WMELON_SQLITE_DIR and WMELON_SIMDJSON_DIR must be set (see native/android-jsi/build.gradle)")
endif()

set(SQLITE_VERSION sqlite-amalgamation-3460000)
set(SQLITE_SRC_DIR ${WMELON_SQLITE_DIR}/${SQLITE_VERSION})
set(SIMDJSON_SRC_DIR ${WMELON_SIMDJSON_DIR}/src)
set(SHARED_DIR ${CMAKE_CURRENT_SOURCE_DIR}/../../../../shared)

# React Native's JSI (headers + library), via Prefab
find_package(ReactAndroid REQUIRED CONFIG)

# -------------------------------------------------
# Build configuration

# simdjson is slow without optimization
set(CMAKE_CXX_FLAGS_DEBUG "-Os") # comment out for JSI debugging
set(CMAKE_CXX_FLAGS_RELEASE "-Os")

# TODO: Configure sqlite with compile-time options
# https://www.sqlite.org/compile.html

# -------------------------------------------------
# Source files

file(GLOB ANDROID_JSI_SRC_FILES ${CMAKE_CURRENT_SOURCE_DIR}/*.cpp)
file(GLOB SHARED_SRC_FILES ${SHARED_DIR}/*.cpp)

add_library(watermelondb-jsi SHARED
        # vendor files
        ${SQLITE_SRC_DIR}/sqlite3.c
        ${SIMDJSON_SRC_DIR}/simdjson.cpp
        # our sources
        ${ANDROID_JSI_SRC_FILES}
        ${SHARED_SRC_FILES})

target_include_directories(watermelondb-jsi PRIVATE
        ${SHARED_DIR}
        ${SQLITE_SRC_DIR}
        ${SIMDJSON_SRC_DIR})

# Enable Android 16kb native library alignment
target_link_options(watermelondb-jsi PRIVATE "-Wl,-z,max-page-size=16384")

target_link_libraries(watermelondb-jsi
        ReactAndroid::jsi
        android
        log)
