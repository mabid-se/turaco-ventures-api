import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { type DiscoveryService, MetadataScanner } from '@nestjs/core';
import { PERMISSION_METADATA_KEY } from '../../src/auth/permissions.js';
import { API_PREFIX } from '../../src/common/setup-app.js';

/**
 * Lists every controller route of a running app with its HTTP method and the
 * permission its `@RequirePermission()` set, if any. Shared by the route audit
 * (every guarded route has a permission) and the role matrix (M7-03), so a new
 * route is checked without being listed anywhere by hand.
 */

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export type DiscoveredRoute = {
  method: HttpMethod;
  path: string;
  permission: string | undefined;
};

function toPaths(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === 'string');
  }
  if (typeof value === 'string' && value.length > 0) {
    return [value];
  }
  return [''];
}

function joinRoute(controllerPath: string, methodPath: string): string {
  const segments = [API_PREFIX, controllerPath, methodPath]
    .flatMap((segment) => segment.split('/'))
    .filter((segment) => segment.length > 0);
  return `/${segments.join('/')}`;
}

function readPermission(metatype: Function, handler: Function): string | undefined {
  const fromHandler: unknown = Reflect.getMetadata(PERMISSION_METADATA_KEY, handler);
  if (typeof fromHandler === 'string') {
    return fromHandler;
  }
  const fromClass: unknown = Reflect.getMetadata(PERMISSION_METADATA_KEY, metatype);
  return typeof fromClass === 'string' ? fromClass : undefined;
}

function readMethod(handler: Function): HttpMethod {
  const value = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod;
  return RequestMethod[value].toLowerCase() as HttpMethod;
}

function routesOf(metatype: Function, instance: object): DiscoveredRoute[] {
  const prototype = Object.getPrototypeOf(instance) as object;
  const controllerPaths = toPaths(Reflect.getMetadata(PATH_METADATA, metatype));
  const routes: DiscoveredRoute[] = [];

  for (const methodName of new MetadataScanner().getAllMethodNames(prototype)) {
    const handler = (instance as Record<string, unknown>)[methodName];
    if (
      typeof handler !== 'function' ||
      Reflect.getMetadata(METHOD_METADATA, handler) === undefined
    ) {
      continue;
    }
    const methodPaths = toPaths(Reflect.getMetadata(PATH_METADATA, handler));
    for (const controllerPath of controllerPaths) {
      for (const methodPath of methodPaths) {
        routes.push({
          method: readMethod(handler),
          path: joinRoute(controllerPath, methodPath),
          permission: readPermission(metatype, handler),
        });
      }
    }
  }
  return routes;
}

export function collectRoutes(discovery: DiscoveryService): DiscoveredRoute[] {
  return discovery.getControllers().flatMap((wrapper) => {
    const instance = wrapper.instance as object | null;
    if (wrapper.metatype === null || instance === null) {
      return [];
    }
    return routesOf(wrapper.metatype, instance);
  });
}

/** Admin and `/me` routes must carry a permission. */
export function needsPermission(path: string): boolean {
  const mePath = `/${API_PREFIX}/me`;
  return (
    path.startsWith(`/${API_PREFIX}/admin/`) || path === mePath || path.startsWith(`${mePath}/`)
  );
}

/** Public and health routes must never carry one. */
export function staysPublic(path: string): boolean {
  return path.startsWith(`/${API_PREFIX}/public/`) || path.startsWith(`/${API_PREFIX}/health`);
}
