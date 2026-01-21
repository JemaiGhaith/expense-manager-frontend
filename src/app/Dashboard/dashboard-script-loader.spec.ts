import { TestBed } from '@angular/core/testing';

import { DashboardScriptLoader } from './dashboard-script-loader';

describe('DashboardScriptLoader', () => {
  let service: DashboardScriptLoader;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(DashboardScriptLoader);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
